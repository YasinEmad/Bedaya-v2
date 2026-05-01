import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import sequelize from '../../db/sequelize.js';
import { byIdOrCode } from '../../utils/patients.js';
import { fail, ok } from '../../utils/http.js';
import { pushAuditLog } from '../audit/service.js';
import {
  cascadeDeletePatientRelatedRecords,
  patientCascadeIdentifiers,
} from './cascadeDelete.js';
import { AdultPatient, PediatricPatient } from './model.js';
import {
  buildAdultPreview,
  buildPatientSearchWhere,
  buildPediatricCode,
  nowIso,
  patientDisplayName,
  validateAdultRecord,
} from './service.js';

const CLINIC_REFERRAL_KEYS = new Set([
  'internalMedicine',
  'cardiology',
  'surgery',
  'ophthalmology',
  'obstetricGynecology',
  'ENT',
  'dermatology',
  'orthopedics',
  'dental',
  'pediatrics',
]);

function normalizeReferralTimestamps(
  previousData: Record<string, unknown>,
  nextData: Record<string, unknown>,
  ts: string,
): Record<string, unknown> {
  const prevReferrals = (previousData.referrals as Record<string, unknown>) ?? {};
  const nextReferrals = (nextData.referrals as Record<string, unknown>) ?? {};
  const prevTs = (previousData.referralTimestamps as Record<string, unknown>) ?? {};
  const nextTs: Record<string, string> = {};

  for (const [key, value] of Object.entries(nextReferrals)) {
    if (!CLINIC_REFERRAL_KEYS.has(key)) continue;
    const isTrue = value === true;
    if (!isTrue) continue;
    const existing = String(prevTs[key] ?? '').trim();
    const wasAlreadyReferred = prevReferrals[key] === true;
    // "Latest referral ever": refresh timestamp only when referral gets turned on now.
    nextTs[key] = !wasAlreadyReferred || !existing ? ts : existing;
  }

  return { ...nextData, referralTimestamps: nextTs };
}

export function createPatientsRouter() {
  const router = Router();

  router.get('/patients/adults', async (req: Request, res: Response) => {
    try {
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
      const search = String(req.query.search || '').trim().toLowerCase();
      const where = buildPatientSearchWhere(search);
      const { count, rows } = await AdultPatient.findAndCountAll({
        where,
        order: [['createdAt', 'DESC']],
        offset: (page - 1) * limit,
        limit,
      });
      return res.json({
        success: true,
        data: rows.map((r) => r.data),
        pagination: { total: count, page, limit, pages: Math.max(1, Math.ceil(count / limit)) },
        message: 'OK',
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/patients/adults/:patientId', async (req: Request, res: Response) => {
    try {
      const id = req.params.patientId;
      const p = await AdultPatient.findOne({ where: byIdOrCode(id) });
      if (!p) return fail(res, 404, 'Patient not found');
      return ok(res, p.data);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/patients/adults', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const { patientCode, preview } = buildAdultPreview(body);
      const requiredErr = validateAdultRecord(preview);
      if (requiredErr) return fail(res, 400, requiredErr);

      const existing = await AdultPatient.findOne({ where: { patientCode } });
      if (existing) return fail(res, 409, 'Duplicate patient code');

      const ts = nowIso();
      const id = randomUUID();
      const doc = normalizeReferralTimestamps(
        {},
        { ...body, _id: id, patientCode, createdAt: ts, updatedAt: ts },
        ts,
      );

      await AdultPatient.create({
        _id: id,
        patientCode,
        patientName: String(body.patientName || ''),
        data: doc,
        createdAt: ts,
      });

      pushAuditLog({
        domain: 'patients',
        action: 'create',
        entity: 'adult-patient',
        entityId: patientCode || id,
        actor: req.authUser,
        subjectLabel: patientDisplayName(doc),
      }).catch((err) => console.error('Audit log error:', err));
      return res.status(201).json({ success: true, data: doc, message: 'Created' });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put('/patients/adults/:patientId', async (req: Request, res: Response) => {
    try {
      const patientId = req.params.patientId;
      const body = req.body as Record<string, unknown>;
      const row = await AdultPatient.findOne({ where: byIdOrCode(patientId) });
      if (!row) return fail(res, 404, 'Patient not found');

      const currentData = row.data as Record<string, unknown>;
      const ts = nowIso();
      const merged = normalizeReferralTimestamps(
        currentData,
        { ...currentData, ...body, updatedAt: ts } as Record<string, unknown>,
        ts,
      );
      const validationErr = validateAdultRecord(merged);
      if (validationErr) return fail(res, 400, validationErr);

      row.patientName = String(merged.patientName || row.patientName);
      row.data = merged;
      await row.save();

      pushAuditLog({
        domain: 'patients',
        action: 'update',
        entity: 'adult-patient',
        entityId: patientId,
        actor: req.authUser,
        subjectLabel: patientDisplayName(merged),
      }).catch((err) => console.error('Audit log error:', err));
      return ok(res, merged);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/patients/adults/:patientId', async (req: Request, res: Response) => {
    try {
      const patientId = req.params.patientId;
      const row = await AdultPatient.findOne({ where: byIdOrCode(patientId) });
      if (!row) return fail(res, 404, 'Patient not found');
      const deletedName = patientDisplayName(row.data as Record<string, unknown>);
      const t = await sequelize.transaction();
      try {
        await cascadeDeletePatientRelatedRecords(patientCascadeIdentifiers(row), t, {
          dispensingDeletedBy: req.authUser?.id,
        });
        await row.destroy({ transaction: t });
        await t.commit();
      } catch (e) {
        await t.rollback();
        throw e;
      }
      await pushAuditLog({
        domain: 'patients',
        action: 'delete',
        entity: 'adult-patient',
        entityId: patientId,
        actor: req.authUser,
        subjectLabel: deletedName,
      });
      return ok(res, { deleted: true });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/patients/pediatrics', async (req: Request, res: Response) => {
    try {
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
      const search = String(req.query.search || '').trim().toLowerCase();
      const where = buildPatientSearchWhere(search);
      const { count, rows } = await PediatricPatient.findAndCountAll({
        where,
        order: [['createdAt', 'DESC']],
        offset: (page - 1) * limit,
        limit,
      });
      return res.json({
        success: true,
        data: rows.map((r) => ({
          _id: r._id,
          patientCode: r.patientCode,
          patientName: r.patientName,
          createdAt: r.createdAt,
          ...(r.data as Record<string, unknown>),
        })),
        pagination: { total: count, page, limit, pages: Math.max(1, Math.ceil(count / limit)) },
        message: 'OK',
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/patients/pediatrics/:patientId', async (req: Request, res: Response) => {
    try {
      const id = req.params.patientId;
      const p = await PediatricPatient.findOne({ where: byIdOrCode(id) });
      if (!p) return fail(res, 404, 'Patient not found');
      return ok(res, {
        _id: p._id,
        patientCode: p.patientCode,
        patientName: p.patientName,
        createdAt: p.createdAt,
        ...(p.data as Record<string, unknown>),
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/patients/pediatrics', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const patientCode = buildPediatricCode(body);

      const existing = await PediatricPatient.findOne({ where: { patientCode } });
      if (existing) return fail(res, 409, 'Duplicate patient code');

      const ts = nowIso();
      const id = randomUUID();
      const doc = normalizeReferralTimestamps(
        {},
        { ...body, _id: id, patientCode, createdAt: ts, updatedAt: ts },
        ts,
      );

      await PediatricPatient.create({
        _id: id,
        patientCode,
        patientName: String(body.patientName || ''),
        data: doc,
        createdAt: ts,
      });

      pushAuditLog({
        domain: 'patients',
        action: 'create',
        entity: 'pediatric-patient',
        entityId: patientCode || id,
        actor: req.authUser,
        subjectLabel: patientDisplayName(doc),
      }).catch((err) => console.error('Audit log error:', err));
      return res.status(201).json({ success: true, data: doc, message: 'Created' });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put('/patients/pediatrics/:patientId', async (req: Request, res: Response) => {
    try {
      const patientId = req.params.patientId;
      const body = req.body as Record<string, unknown>;
      const row = await PediatricPatient.findOne({ where: byIdOrCode(patientId) });
      if (!row) return fail(res, 404, 'Patient not found');

      const currentData = row.data as Record<string, unknown>;
      const ts = nowIso();
      const merged = normalizeReferralTimestamps(
        currentData,
        { ...currentData, ...body, updatedAt: ts } as Record<string, unknown>,
        ts,
      );
      row.patientName = String(merged.patientName || row.patientName);
      row.data = merged;
      await row.save();

      await pushAuditLog({
        domain: 'patients',
        action: 'update',
        entity: 'pediatric-patient',
        entityId: patientId,
        actor: req.authUser,
        subjectLabel: patientDisplayName(merged),
      });
      return ok(res, merged);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/patients/pediatrics/:patientId', async (req: Request, res: Response) => {
    try {
      const patientId = req.params.patientId;
      const row = await PediatricPatient.findOne({ where: byIdOrCode(patientId) });
      if (!row) return fail(res, 404, 'Patient not found');
      const deletedName = patientDisplayName(row.data as Record<string, unknown>);
      const t = await sequelize.transaction();
      try {
        await cascadeDeletePatientRelatedRecords(patientCascadeIdentifiers(row), t, {
          dispensingDeletedBy: req.authUser?.id,
        });
        await row.destroy({ transaction: t });
        await t.commit();
      } catch (e) {
        await t.rollback();
        throw e;
      }
      await pushAuditLog({
        domain: 'patients',
        action: 'delete',
        entity: 'pediatric-patient',
        entityId: patientId,
        actor: req.authUser,
        subjectLabel: deletedName,
      });
      return ok(res, { deleted: true });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
