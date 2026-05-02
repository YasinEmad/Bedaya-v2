import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { Op } from 'sequelize';
import sequelize from '../../db/sequelize.js';
import { attachResolvedPatientName } from '../../patientJoin.js';
import { fail, nowIso, ok } from '../../utils/http.js';
import {
  createKindSchema,
  createMedicineSchema,
  createStockMovementSchema,
  stockMovementListQuerySchema,
  updateKindSchema,
  updateMedicineSchema,
} from '../../../shared/schemas/medicine.js';
import type { KindLike } from '../../../shared/pharmacyTierQuantity.js';
import { sumTierPartsToBase } from '../../../shared/pharmacyTierQuantity.js';
import { pushAuditLog } from '../audit/service.js';
import { Dispensing, Kind, Medicine, StockMovement } from './model.js';
import {
  createStockMovement,
  isThresholdActive,
  parseDispensingLine,
  signedMovementQuantity,
} from './service.js';

function kindLikeRow(kind: Kind): KindLike {
  return {
    medicineType: kind.medicineType,
    pillsPerStrip: kind.pillsPerStrip ?? undefined,
    stripsPerBox: kind.stripsPerBox ?? undefined,
    sachetsPerBox: kind.sachetsPerBox ?? undefined,
  };
}

/** Payload parser for remaining tier rows (given later — does not affect stock). */
function parseRemainingPartsPayload(raw: unknown):
  | { ok: false; error: string }
  | { ok: true; parts: Array<{ dispenseTier: string; tierAmount: number }> } {
  if (raw === undefined || raw === null) return { ok: true, parts: [] };
  if (!Array.isArray(raw)) return { ok: false, error: 'remainingQuantityParts must be an array' };
  const parts: Array<{ dispenseTier: string; tierAmount: number }> = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Invalid remainingQuantityParts entry' };
    }
    const rec = item as Record<string, unknown>;
    const tier = String(rec.dispenseTier ?? '').trim();
    const tam = rec.tierAmount;
    const amt =
      typeof tam === 'number'
        ? tam
        : typeof tam === 'string' && /^\d+$/.test(tam.trim())
          ? Number.parseInt(tam.trim(), 10)
          : NaN;
    if (!Number.isInteger(amt) || amt < 0) {
      return { ok: false, error: 'Invalid tierAmount in remainingQuantityParts' };
    }
    parts.push({ dispenseTier: tier, tierAmount: amt });
  }
  return { ok: true, parts };
}

export function createPharmacyRouter() {
  const router = Router();

  router.get('/pharmacy/medicines', async (req: Request, res: Response) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const rawPage = req.query.page;
      const rawLimit = req.query.limit;
      const hasPagination = rawPage !== undefined || rawLimit !== undefined;
      const page = Math.max(1, parseInt(String(rawPage || '1'), 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(String(rawLimit || '10'), 10) || 10));
      const medicines = await Medicine.findAll({
        order: [['createdAt', 'DESC']],
        include: [{ model: Kind, as: 'kinds', required: false }],
      });
      const result = medicines.map((med) => {
        const row = med.toJSON() as Record<string, unknown>;
        return {
          ...row,
          kinds: Array.isArray(row.kinds) ? row.kinds : [],
        };
      });
      const filtered = result.filter((med) => {
        if (!search) return true;
        const medRow = med as Record<string, unknown>;
        const kinds = Array.isArray(med.kinds) ? med.kinds : [];
        const haystack = [
          String(medRow.name || ''),
          String(medRow.barcode || ''),
          ...kinds.map(
            (k) =>
              `${String((k as Record<string, unknown>).kindName || '')} ${String((k as Record<string, unknown>).medicineType || '')} ${String((k as Record<string, unknown>).expirationDate || '')}`,
          ),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(search);
      });
      if (!hasPagination) {
        return ok(res, filtered);
      }
      const total = filtered.length;
      const paged = filtered.slice((page - 1) * limit, page * limit);
      return res.json({
        success: true,
        data: paged,
        pagination: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) },
        message: 'OK',
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/pharmacy/medicines/by-name', async (req: Request, res: Response) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      if (!name) return fail(res, 400, 'Medicine name is required');

      const existing = await Medicine.findOne({
        where: {
          name: { [Op.iLike]: name },
        },
        include: [{ model: Kind, as: 'kinds', required: false }],
      });
      if (existing) {
        const row = existing.toJSON() as Record<string, unknown>;
        return ok(res, {
          ...row,
          kinds: Array.isArray(row.kinds) ? row.kinds : [],
        });
      }

      const ts = nowIso();
      const medicineId = randomUUID();
      const generatedBarcode = `PENDING-${randomUUID()}`;
      const created = await Medicine.create({
        _id: medicineId,
        barcode: generatedBarcode,
        name,
        createdAt: ts,
        updatedAt: ts,
      });

      pushAuditLog({
        domain: 'pharmacy',
        action: 'create',
        entity: 'medicine',
        entityId: medicineId,
        actor: req.authUser,
        subjectLabel: name,
      }).catch((err) => console.error('Audit log error:', err));

      return res.status(201).json({
        success: true,
        data: { ...created.toJSON(), kinds: [] },
        message: 'Medicine created successfully',
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/pharmacy/medicines/:medicineId', async (req: Request, res: Response) => {
    try {
      const medicine = await Medicine.findByPk(req.params.medicineId);
      if (!medicine) return fail(res, 404, 'Medicine not found');
      const kinds = await Kind.findAll({ where: { medicineId: medicine._id } });
      return ok(res, { ...medicine.toJSON(), kinds });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/pharmacy/medicines', async (req: Request, res: Response) => {
    try {
      const validation = createMedicineSchema.safeParse(req.body);
      if (!validation.success) {
        return fail(res, 400, 'Validation failed', validation.error.issues);
      }

      const { barcode, name, kinds } = validation.data;
      const kindUniquenessKeys = new Set<string>();
      for (const kind of kinds) {
        const key = `${kind.kindName.trim().toLowerCase()}|${kind.medicineType}|${kind.expirationDate}`;
        if (kindUniquenessKeys.has(key)) {
          return fail(
            res,
            409,
            `Duplicate kind entry for "${kind.kindName}" (${kind.medicineType}) with expiration ${kind.expirationDate}`,
          );
        }
        kindUniquenessKeys.add(key);
      }

      const existing = await Medicine.findOne({ where: { barcode } });
      if (existing) return fail(res, 409, 'Barcode already exists');

      const t = await sequelize.transaction();
      try {
        const ts = nowIso();
        const medicineId = randomUUID();

        await Medicine.create(
          {
            _id: medicineId,
            barcode,
            name,
            createdAt: ts,
            updatedAt: ts,
          },
          { transaction: t },
        );

        const kindRecords = await Promise.all(
          kinds.map((kind) =>
            Kind.create(
              {
                _id: randomUUID(),
                medicineId,
                kindName: kind.kindName,
                medicineType: kind.medicineType,
                expirationDate: kind.expirationDate,
                freeSample: kind.freeSample ?? false,
                warningThreshold: kind.warningThreshold ?? null,
                quantity: kind.quantity ?? 0,
                pillsPerStrip: (kind as any).pillsPerStrip ?? null,
                stripsPerBox: (kind as any).stripsPerBox ?? null,
                sachetsPerBox: (kind as any).sachetsPerBox ?? null,
                createdAt: ts,
                updatedAt: ts,
              },
              { transaction: t },
            ),
          ),
        );

        await t.commit();
        pushAuditLog({
          domain: 'pharmacy',
          action: 'create',
          entity: 'medicine',
          entityId: medicineId,
          actor: req.authUser,
          subjectLabel: name,
        }).catch((err) => console.error('Audit log error:', err));

        return res.status(201).json({
          success: true,
          data: {
            _id: medicineId,
            barcode,
            name,
            createdAt: ts,
            updatedAt: ts,
            kinds: kindRecords.map((k) => k.toJSON()),
          },
          message: 'Medicine created successfully',
        });
      } catch (err) {
        await t.rollback();
        throw err;
      }
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put('/pharmacy/medicines/:medicineId', async (req: Request, res: Response) => {
    try {
      const validation = updateMedicineSchema.safeParse(req.body);
      if (!validation.success) {
        return fail(res, 400, 'Validation failed', validation.error.issues);
      }

      const medicine = await Medicine.findByPk(req.params.medicineId);
      if (!medicine) return fail(res, 404, 'Medicine not found');

      const { barcode, name } = validation.data;
      const ts = nowIso();

      if (barcode && barcode !== medicine.barcode) {
        const existing = await Medicine.findOne({ where: { barcode } });
        if (existing) return fail(res, 409, 'Barcode already exists');
        medicine.barcode = barcode;
      }

      if (name) medicine.name = name;
      medicine.updatedAt = ts;
      await medicine.save();

      await pushAuditLog({
        domain: 'pharmacy',
        action: 'update',
        entity: 'medicine',
        entityId: req.params.medicineId,
        actor: req.authUser,
        subjectLabel: medicine.name,
      });

      const kinds = await Kind.findAll({ where: { medicineId: medicine._id } });
      return ok(res, { ...medicine.toJSON(), kinds });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/pharmacy/medicines/:medicineId', async (req: Request, res: Response) => {
    try {
      const medicine = await Medicine.findByPk(req.params.medicineId);
      if (!medicine) return fail(res, 404, 'Medicine not found');

      const t = await sequelize.transaction();
      try {
        await Kind.destroy({ where: { medicineId: medicine._id }, transaction: t });
        await medicine.destroy({ transaction: t });
        await t.commit();

        await pushAuditLog({
          domain: 'pharmacy',
          action: 'delete',
          entity: 'medicine',
          entityId: req.params.medicineId,
          actor: req.authUser,
          subjectLabel: medicine.name,
        });

        return ok(res, { deleted: true });
      } catch (err) {
        await t.rollback();
        throw err;
      }
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/pharmacy/medicines/:medicineId/kinds', async (req: Request, res: Response) => {
    try {
      const validation = createKindSchema.safeParse(req.body);
      if (!validation.success) {
        return fail(res, 400, 'Validation failed', validation.error.issues);
      }

      const medicine = await Medicine.findByPk(req.params.medicineId);
      if (!medicine) return fail(res, 404, 'Medicine not found');

      const ts = nowIso();
      const kindId = randomUUID();
      const duplicateKind = await Kind.findOne({
        where: {
          medicineId: medicine._id,
          kindName: validation.data.kindName,
          medicineType: validation.data.medicineType,
          expirationDate: validation.data.expirationDate,
        },
      });
      if (duplicateKind) {
        return fail(
          res,
          409,
          `Kind "${validation.data.kindName}" (${validation.data.medicineType}) with expiration ${validation.data.expirationDate} already exists`,
        );
      }

      const kind = await Kind.create({
        _id: kindId,
        medicineId: medicine._id,
        kindName: validation.data.kindName,
        medicineType: validation.data.medicineType,
        expirationDate: validation.data.expirationDate,
        freeSample: validation.data.freeSample ?? false,
        warningThreshold: validation.data.warningThreshold ?? null,
        quantity: validation.data.quantity ?? 0,
        pillsPerStrip: (validation.data as any).pillsPerStrip ?? null,
        stripsPerBox: (validation.data as any).stripsPerBox ?? null,
        sachetsPerBox: (validation.data as any).sachetsPerBox ?? null,
        createdAt: ts,
        updatedAt: ts,
      });

      await pushAuditLog({
        domain: 'pharmacy',
        action: 'create',
        entity: 'medicine-kind',
        entityId: kindId,
        actor: req.authUser,
        subjectLabel: `${medicine.name} - ${validation.data.kindName}`,
      });

      return res.status(201).json({
        success: true,
        data: kind.toJSON(),
        message: 'Kind created successfully',
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put('/pharmacy/kinds/:kindId', async (req: Request, res: Response) => {
    try {
      const validation = updateKindSchema.safeParse(req.body);
      if (!validation.success) {
        return fail(res, 400, 'Validation failed', validation.error.issues);
      }

      const kind = await Kind.findByPk(req.params.kindId);
      if (!kind) return fail(res, 404, 'Kind not found');

      const ts = nowIso();
      const nextKindName = validation.data.kindName ?? kind.kindName;
      const nextMedicineType = validation.data.medicineType ?? kind.medicineType;
      const nextExpirationDate = validation.data.expirationDate ?? kind.expirationDate;
      const duplicateKind = await Kind.findOne({
        where: {
          medicineId: kind.medicineId,
          kindName: nextKindName,
          medicineType: nextMedicineType,
          expirationDate: nextExpirationDate,
          _id: { [Op.ne]: kind._id },
        },
      });
      if (duplicateKind) {
        return fail(
          res,
          409,
          `Kind "${nextKindName}" (${nextMedicineType}) with expiration ${nextExpirationDate} already exists`,
        );
      }

      if (validation.data.kindName !== undefined) kind.kindName = validation.data.kindName;
      if (validation.data.medicineType !== undefined) kind.medicineType = validation.data.medicineType;
      if (validation.data.expirationDate !== undefined) kind.expirationDate = validation.data.expirationDate;
      if (validation.data.freeSample !== undefined) kind.freeSample = validation.data.freeSample;
      if (validation.data.warningThreshold !== undefined)
        kind.warningThreshold = validation.data.warningThreshold ?? null;
      if (validation.data.quantity !== undefined) kind.quantity = validation.data.quantity;
      if ((validation.data as any).pillsPerStrip !== undefined)
        kind.pillsPerStrip = (validation.data as any).pillsPerStrip ?? null;
      if ((validation.data as any).stripsPerBox !== undefined)
        kind.stripsPerBox = (validation.data as any).stripsPerBox ?? null;
      if ((validation.data as any).sachetsPerBox !== undefined)
        kind.sachetsPerBox = (validation.data as any).sachetsPerBox ?? null;
      kind.updatedAt = ts;
      await kind.save();

      await pushAuditLog({
        domain: 'pharmacy',
        action: 'update',
        entity: 'medicine-kind',
        entityId: req.params.kindId,
        actor: req.authUser,
        subjectLabel: kind.kindName,
      });

      return ok(res, kind.toJSON());
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/pharmacy/kinds/:kindId', async (req: Request, res: Response) => {
    try {
      const kind = await Kind.findByPk(req.params.kindId);
      if (!kind) return fail(res, 404, 'Kind not found');
      const kindCount = await Kind.count({ where: { medicineId: kind.medicineId } });
      if (kindCount <= 1) {
        return fail(res, 400, 'Medicine must have at least one kind');
      }

      await kind.destroy();
      await pushAuditLog({
        domain: 'pharmacy',
        action: 'delete',
        entity: 'medicine-kind',
        entityId: req.params.kindId,
        actor: req.authUser,
        subjectLabel: kind.kindName,
      });
      return ok(res, { deleted: true });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/pharmacy/kinds/:kindId/low-stock', async (req: Request, res: Response) => {
    try {
      const kind = await Kind.findByPk(req.params.kindId);
      if (!kind) return fail(res, 404, 'Kind not found');

      const isLowStock = isThresholdActive(kind.warningThreshold) && kind.quantity <= kind.warningThreshold;
      return ok(res, {
        kindId: kind._id,
        quantity: kind.quantity,
        warningThreshold: kind.warningThreshold,
        isLowStock,
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/pharmacy/kinds/:kindId/balance', async (req: Request, res: Response) => {
    try {
      const kind = await Kind.findByPk(req.params.kindId);
      if (!kind) return fail(res, 404, 'Kind not found');
      const rows = await StockMovement.findAll({
        where: { kindId: kind._id },
        order: [['createdAt', 'DESC']],
      });
      const ledgerBalance = rows.reduce((sum, row) => {
        return sum + signedMovementQuantity(row.direction, Number(row.quantity || 0));
      }, 0);
      return ok(res, {
        kindId: kind._id,
        medicineId: kind.medicineId,
        ledgerBalance,
        cachedQuantity: kind.quantity,
        movementCount: rows.length,
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/pharmacy/stock/movements', async (req: Request, res: Response) => {
    try {
      const queryValidation = stockMovementListQuerySchema.safeParse({
        kindId: typeof req.query.kindId === 'string' ? req.query.kindId : undefined,
        medicineId: typeof req.query.medicineId === 'string' ? req.query.medicineId : undefined,
        direction: typeof req.query.direction === 'string' ? req.query.direction : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });
      if (!queryValidation.success) {
        return fail(res, 400, 'Validation failed', queryValidation.error.issues);
      }

      const { kindId, medicineId, direction, from, to, limit } = queryValidation.data;
      const where: Record<string, unknown> = {};
      if (kindId) where.kindId = kindId;
      if (medicineId) where.medicineId = medicineId;
      if (direction) where.direction = direction;
      if (from || to) {
        where.createdAt = {
          ...(from ? { [Op.gte]: from } : {}),
          ...(to ? { [Op.lte]: to } : {}),
        };
      }

      const rows = await StockMovement.findAll({
        where,
        order: [['createdAt', 'DESC']],
        limit: limit ?? 100,
      });
      const movements = rows.map((r) => r.toJSON() as Record<string, unknown>);
      const kindIds = Array.from(new Set(movements.map((m) => String(m.kindId || '')).filter(Boolean)));
      const dispensingRefIds = Array.from(
        new Set(
          movements
            .filter((m) => {
              const rt = String(m.referenceType || '');
              return (
                (rt === 'dispensing' || rt === 'dispensing-edit' || rt === 'dispensing-delete') &&
                Boolean(m.referenceId)
              );
            })
            .map((m) => String(m.referenceId)),
        ),
      );

      const patientByDispensingId = new Map<string, { patientName?: string; patientCode?: string }>();
      if (dispensingRefIds.length > 0) {
        const dispensingRows = await Dispensing.findAll({
          where: { _id: { [Op.in]: dispensingRefIds } },
        });
        dispensingRows.forEach((d) => {
          const doc = d.data as Record<string, unknown>;
          patientByDispensingId.set(String(d._id), {
            patientName: typeof doc.patientName === 'string' ? doc.patientName : undefined,
            patientCode: typeof doc.patientCode === 'string' ? doc.patientCode : undefined,
          });
        });
      }

      const kindNameById = new Map<string, string>();
      if (kindIds.length > 0) {
        const kinds = await Kind.findAll({
          where: { _id: { [Op.in]: kindIds } },
        });
        kinds.forEach((k) => kindNameById.set(String(k._id), String(k.kindName || '')));
      }

      const enriched = movements.map((m) => {
        const refId = String(m.referenceId || '');
        const patient = refId ? patientByDispensingId.get(refId) : undefined;
        return {
          ...m,
          kindName: kindNameById.get(String(m.kindId || '')) || undefined,
          patientName: patient?.patientName,
          patientCode: patient?.patientCode,
        };
      });
      return ok(res, enriched);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/pharmacy/stock/movements', async (req: Request, res: Response) => {
    try {
      const validation = createStockMovementSchema.safeParse(req.body);
      if (!validation.success) {
        return fail(res, 400, 'Validation failed', validation.error.issues);
      }

      const { kindId, medicineId, direction, quantity, reason, referenceId, referenceType } = validation.data;
      const t = await sequelize.transaction();
      try {
        const kind = await Kind.findByPk(kindId, { transaction: t, lock: true });
        if (!kind) {
          await t.rollback();
          return fail(res, 404, 'Kind not found');
        }
        if (medicineId && medicineId !== kind.medicineId) {
          await t.rollback();
          return fail(res, 400, 'kindId does not belong to medicineId');
        }
        const medicine = await Medicine.findByPk(kind.medicineId, { transaction: t });
        if (!medicine) {
          await t.rollback();
          return fail(res, 404, 'Medicine not found');
        }

        const signedQty = signedMovementQuantity(direction, quantity);
        const nextQty = Number(kind.quantity) + signedQty;
        if (nextQty < 0) {
          await t.rollback();
          return fail(res, 400, 'Insufficient stock');
        }

        kind.quantity = nextQty;
        kind.updatedAt = nowIso();
        await kind.save({ transaction: t });

        const movement = await createStockMovement({
          kindId: kind._id,
          medicineId: kind.medicineId,
          direction,
          quantity,
          reason,
          referenceId,
          referenceType,
          createdBy: req.authUser?.id,
          transaction: t,
        });
        await t.commit();

        await pushAuditLog({
          domain: 'pharmacy',
          action: 'create',
          entity: 'stock-movement',
          entityId: movement._id,
          actor: req.authUser,
          subjectLabel: `${medicine.name} - ${kind.kindName}`,
        });

        return res.status(201).json({
          success: true,
          data: {
            movement: movement.toJSON(),
            kind: kind.toJSON(),
          },
          message: 'Stock movement recorded',
        });
      } catch (err) {
        await t.rollback();
        throw err;
      }
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put('/pharmacy/kinds/:kindId/quantity', async (_req: Request, res: Response) => {
    return fail(
      res,
      410,
      'Direct quantity updates are disabled. Use POST /api/v1/pharmacy/stock/movements instead.',
    );
  });

  router.get('/pharmacy/dispensing/history', async (req: Request, res: Response) => {
    try {
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '10'), 10) || 10));
      const search = String(req.query.search || '').trim().toLowerCase();
      const rows = search
        ? await Dispensing.findAll({
            order: [['createdAt', 'DESC']],
          })
        : (
            await Dispensing.findAndCountAll({
              order: [['createdAt', 'DESC']],
              offset: (page - 1) * limit,
              limit,
            })
          ).rows;
      const docs = rows.map((r) => r.data as Record<string, unknown>);
      const withNames = await attachResolvedPatientName(docs, (r) => String(r.patientId));
      const sorted = withNames
        .sort((a, b) => {
          const da = new Date(String(b.dispensedAt || b.createdAt)).getTime();
          const db2 = new Date(String(a.dispensedAt || a.createdAt)).getTime();
          return da - db2;
        })
        .filter((doc) => {
          if (!search) return true;
          const haystack = [
            String(doc.patientName || ''),
            String(doc.patientCode || ''),
            String(doc.medicineName || ''),
            String(doc.kindName || ''),
            String(doc.notes || ''),
            JSON.stringify(doc),
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(search);
        });
      const total = sorted.length;
      const paged = sorted.slice((page - 1) * limit, page * limit);
      return res.json({
        success: true,
        data: paged,
        pagination: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) },
        message: 'OK',
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/pharmacy/dispensing', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const patientId = String(body.patientId || '').trim();
      const patientName = String(body.patientName || '');
      const patientCode =
        typeof body.patientCode === 'string' && body.patientCode.trim()
          ? String(body.patientCode).trim()
          : undefined;
      const lines = body.lines as Array<Record<string, unknown>> | undefined;
      if (!patientId || !patientName || !Array.isArray(lines) || lines.length === 0) {
        return fail(res, 400, 'Invalid dispensing payload');
      }
      const t = await sequelize.transaction();
      try {
        const records = [];
        const kindIds = lines
          .map((l) => String(l.kindId || ''))
          .filter((id) => id);
        if (kindIds.length !== lines.length) {
          await t.rollback();
          return fail(res, 400, 'Invalid kind IDs');
        }

        const kinds = await Kind.findAll({
          where: { _id: kindIds },
          transaction: t,
          lock: true,
        });
        if (kinds.length !== kindIds.length) {
          await t.rollback();
          return fail(res, 404, 'Some kinds not found');
        }

        const kindMap = new Map(kinds.map((k) => [k._id, k]));
        const linePrepared: Array<{
          kindId: string;
          qty: number;
          remainingParts: Array<{ dispenseTier: string; tierAmount: number }>;
          remainingQty: number;
          notes: unknown;
        }> = [];

        for (const line of lines) {
          const kindId = String(line.kindId || '');
          const qtyRaw = Number(line.quantity ?? 0);
          const qty = Number.isFinite(qtyRaw) ? Math.floor(qtyRaw) : NaN;
          if (!Number.isInteger(qty) || qty < 0) {
            await t.rollback();
            return fail(res, 400, 'Invalid quantity');
          }

          const parsedRemaining = parseRemainingPartsPayload(line.remainingQuantityParts);
          if (!parsedRemaining.ok) {
            await t.rollback();
            return fail(res, 400, parsedRemaining.error);
          }

          const kind = kindMap.get(kindId);
          if (!kind) {
            await t.rollback();
            return fail(res, 404, 'Kind not found');
          }

          const remainingSum = sumTierPartsToBase(kindLikeRow(kind), parsedRemaining.parts);
          if (!remainingSum.ok) {
            await t.rollback();
            return fail(res, 400, remainingSum.error);
          }
          const remainingQty = remainingSum.base;

          if (qty <= 0 && remainingQty <= 0) {
            await t.rollback();
            return fail(res, 400, 'Each line needs quantity given now and/or remaining later');
          }

          linePrepared.push({
            kindId,
            qty,
            remainingParts: parsedRemaining.parts,
            remainingQty,
            notes: line.notes,
          });
        }

        const medicineIds = [...new Set(kinds.map((k) => k.medicineId))];
        const medicines = await Medicine.findAll({
          where: { _id: medicineIds },
          transaction: t,
        });
        if (medicines.length !== medicineIds.length) {
          await t.rollback();
          return fail(res, 404, 'Some medicines not found');
        }
        const medicineMap = new Map(medicines.map((m) => [m._id, m]));
        const ts = nowIso();

        for (const prepared of linePrepared) {
          const { kindId, qty, remainingParts, remainingQty, notes } = prepared;
          const kind = kindMap.get(kindId)!;
          const medicine = medicineMap.get(kind.medicineId)!;

          let stockMovementId: string | undefined;

          if (qty > 0) {
            kind.quantity -= qty;
            kind.updatedAt = ts;
            await kind.save({ transaction: t });

            const stockMovement = await createStockMovement({
              kindId: kind._id,
              medicineId: medicine._id,
              direction: 'OUT',
              quantity: qty,
              reason: 'dispensing',
              referenceType: 'dispensing',
              createdBy: req.authUser?.id,
              transaction: t,
            });
            stockMovementId = stockMovement._id;

            const id = randomUUID();
            const record = {
              _id: id,
              patientId,
              patientName,
              patientCode,
              medicineId: medicine._id,
              medicineName: medicine.name,
              kindId,
              kindName: kind.kindName,
              quantity: qty,
              remainingQuantity: remainingQty,
              remainingQuantityParts: remainingParts,
              dispensedBy: 'pharmacy',
              dispensedAt: ts,
              notes,
              stockMovementId,
              createdAt: ts,
            };
            await stockMovement.update({ referenceId: id }, { transaction: t });
            await Dispensing.create(
              {
                _id: id,
                patientId,
                medicineId: medicine._id,
                data: record,
                createdAt: ts,
              },
              { transaction: t },
            );
            records.push(record);
            await pushAuditLog({
              domain: 'pharmacy',
              action: 'create',
              entity: 'dispensing',
              entityId: id,
              actor: req.authUser,
            });
          } else {
            const id = randomUUID();
            const record = {
              _id: id,
              patientId,
              patientName,
              patientCode,
              medicineId: medicine._id,
              medicineName: medicine.name,
              kindId,
              kindName: kind.kindName,
              quantity: 0,
              remainingQuantity: remainingQty,
              remainingQuantityParts: remainingParts,
              dispensedBy: 'pharmacy',
              dispensedAt: ts,
              notes,
              createdAt: ts,
            };
            await Dispensing.create(
              {
                _id: id,
                patientId,
                medicineId: medicine._id,
                data: record,
                createdAt: ts,
              },
              { transaction: t },
            );
            records.push(record);
            await pushAuditLog({
              domain: 'pharmacy',
              action: 'create',
              entity: 'dispensing',
              entityId: id,
              actor: req.authUser,
            });
          }
        }

        await t.commit();
        return res.status(201).json({ success: true, data: records, message: 'Dispensed' });
      } catch (err) {
        await t.rollback();
        throw err;
      }
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put('/pharmacy/dispensing/:dispensingId', async (req: Request, res: Response) => {
    try {
      const dispensingId = req.params.dispensingId;
      const body = req.body as Record<string, unknown>;

      const t = await sequelize.transaction();
      try {
        const row = await Dispensing.findByPk(dispensingId, { transaction: t, lock: true });
        if (!row) {
          await t.rollback();
          return fail(res, 404, 'Dispensing record not found');
        }
        const data = row.data as Record<string, unknown>;
        const parsed = parseDispensingLine(data);
        if (!parsed.kindId || !parsed.medicineId) {
          await t.rollback();
          return fail(res, 400, 'Dispensing data is malformed');
        }
        if (!Number.isFinite(parsed.quantity) || parsed.quantity < 0 || !Number.isInteger(parsed.quantity)) {
          await t.rollback();
          return fail(res, 400, 'Dispensing data is malformed');
        }

        const nextQtyRaw =
          body.quantity !== undefined ? Number(body.quantity) : Number(parsed.quantity ?? 0);
        const nextQty = Number.isFinite(nextQtyRaw) ? Math.floor(nextQtyRaw) : NaN;
        if (!Number.isInteger(nextQty) || nextQty < 0) {
          await t.rollback();
          return fail(res, 400, 'Invalid quantity');
        }

        const nextNotes = body.notes !== undefined ? body.notes : parsed.notes;

        let nextRemainingParts = parsed.remainingQuantityParts;
        if (Object.prototype.hasOwnProperty.call(body, 'remainingQuantityParts')) {
          const pr = parseRemainingPartsPayload(body.remainingQuantityParts);
          if (!pr.ok) {
            await t.rollback();
            return fail(res, 400, pr.error);
          }
          nextRemainingParts = pr.parts;
        }

        const kind = await Kind.findByPk(parsed.kindId, { transaction: t, lock: true });
        if (!kind) {
          await t.rollback();
          return fail(res, 404, 'Kind not found');
        }

        const remainingSum = sumTierPartsToBase(kindLikeRow(kind), nextRemainingParts);
        if (!remainingSum.ok) {
          await t.rollback();
          return fail(res, 400, remainingSum.error);
        }
        const nextRemainingQty = remainingSum.base;

        if (nextQty <= 0 && nextRemainingQty <= 0) {
          await t.rollback();
          return fail(res, 400, 'Quantity given now and remaining later cannot both be empty');
        }

        const ts = nowIso();
        const movementIds: string[] = [];

        if (parsed.quantity > 0) {
          kind.quantity += parsed.quantity;
          kind.updatedAt = ts;
          await kind.save({ transaction: t });
          const reverseMovement = await createStockMovement({
            kindId: kind._id,
            medicineId: kind.medicineId,
            direction: 'IN',
            quantity: parsed.quantity,
            reason: 'dispensing-edit-reversal',
            referenceType: 'dispensing-edit',
            referenceId: dispensingId,
            createdBy: req.authUser?.id,
            transaction: t,
          });
          movementIds.push(reverseMovement._id);
        }

        if (nextQty > 0) {
          kind.quantity -= nextQty;
          kind.updatedAt = ts;
          await kind.save({ transaction: t });
          const applyMovement = await createStockMovement({
            kindId: kind._id,
            medicineId: kind.medicineId,
            direction: 'OUT',
            quantity: nextQty,
            reason: 'dispensing-edit-apply',
            referenceType: 'dispensing-edit',
            referenceId: dispensingId,
            createdBy: req.authUser?.id,
            transaction: t,
          });
          movementIds.push(applyMovement._id);
        }

        const updatedData = {
          ...data,
          quantity: nextQty,
          remainingQuantity: nextRemainingQty,
          remainingQuantityParts: nextRemainingParts,
          notes: nextNotes ?? parsed.notes,
          updatedAt: ts,
          ...(movementIds.length > 0 ? { stockAdjustmentMovementIds: movementIds } : {}),
        };
        row.data = updatedData;
        await row.save({ transaction: t });

        await t.commit();
        await pushAuditLog({
          domain: 'pharmacy',
          action: 'update',
          entity: 'dispensing',
          entityId: dispensingId,
          actor: req.authUser,
        });
        return ok(res, updatedData, 'Dispensing updated');
      } catch (err) {
        await t.rollback();
        throw err;
      }
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/pharmacy/dispensing/:dispensingId', async (req: Request, res: Response) => {
    try {
      const dispensingId = req.params.dispensingId;
      const t = await sequelize.transaction();
      try {
        const row = await Dispensing.findByPk(dispensingId, { transaction: t, lock: true });
        if (!row) {
          await t.rollback();
          return fail(res, 404, 'Dispensing record not found');
        }
        const data = row.data as Record<string, unknown>;
        const parsed = parseDispensingLine(data);
        if (!parsed.kindId || !parsed.medicineId) {
          await t.rollback();
          return fail(res, 400, 'Dispensing data is malformed');
        }
        if (!Number.isFinite(parsed.quantity) || parsed.quantity < 0 || !Number.isInteger(parsed.quantity)) {
          await t.rollback();
          return fail(res, 400, 'Dispensing data is malformed');
        }

        const kind = await Kind.findByPk(parsed.kindId, { transaction: t, lock: true });
        if (!kind) {
          await t.rollback();
          return fail(res, 404, 'Kind not found');
        }

        const ts = nowIso();
        if (parsed.quantity > 0) {
          kind.quantity += parsed.quantity;
          kind.updatedAt = ts;
          await kind.save({ transaction: t });

          await createStockMovement({
            kindId: kind._id,
            medicineId: parsed.medicineId,
            direction: 'IN',
            quantity: parsed.quantity,
            reason: 'dispensing-delete-reversal',
            referenceType: 'dispensing-delete',
            referenceId: dispensingId,
            createdBy: req.authUser?.id,
            transaction: t,
          });
        }

        await row.destroy({ transaction: t });
        await t.commit();
        await pushAuditLog({
          domain: 'pharmacy',
          action: 'delete',
          entity: 'dispensing',
          entityId: dispensingId,
          actor: req.authUser,
        });
        return ok(res, { deleted: true, restoredQuantity: parsed.quantity }, 'Dispensing removed');
      } catch (err) {
        await t.rollback();
        throw err;
      }
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/pharmacy/statistics', async (_req: Request, res: Response) => {
    try {
      const medicines = await Medicine.findAll();
      const kinds = await Kind.findAll();

      let lowStockKinds = 0;
      for (const kind of kinds) {
        if (isThresholdActive(kind.warningThreshold) && kind.quantity <= kind.warningThreshold) {
          lowStockKinds++;
        }
      }

      const dispRows = await Dispensing.findAll();
      const monthMap = new Map<string, number>();
      const medCount = new Map<string, { name: string; count: number }>();

      for (const d of dispRows) {
        const dd = d.data as Record<string, unknown>;
        const at = String(dd.dispensedAt || dd.createdAt || '');
        const month = at.slice(0, 7);
        if (month) monthMap.set(month, (monthMap.get(month) || 0) + 1);
        const mname = String(dd.medicineName || 'Unknown');
        const prev = medCount.get(mname) || { name: mname, count: 0 };
        prev.count += Number(dd.quantity || 1);
        medCount.set(mname, prev);
      }

      const monthlyDispensing = [...monthMap.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([month, count]) => ({ month, count }));

      const topMedicines = [...medCount.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, 10)
        .map((x) => ({ medicineName: x.name, dispensedCount: x.count }));

      return ok(res, {
        totalMedicines: medicines.length,
        totalKinds: kinds.length,
        lowStockKinds,
        totalDispensing: dispRows.length,
        monthlyDispensing,
        topMedicines,
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
