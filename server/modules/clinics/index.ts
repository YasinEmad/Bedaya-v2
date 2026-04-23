import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { Op } from 'sequelize';
import { resolvePatientName } from '../../patientJoin.js';
import { byIdOrCode } from '../../utils/patients.js';
import { fail, nowIso, ok } from '../../utils/http.js';
import { pushAuditLog } from '../audit/service.js';
import { AdultPatient, ClinicVisit, PediatricPatient } from './model.js';
import { CommonItem } from '../../models/CommonItem.js';
import {
  attachClinicPatientNames,
  buildClinicStatistics,
  getClinicReferralKey,
} from './service.js';

export function createClinicsRouter() {
  const router = Router();
  const ASSIGNMENT_CATEGORY = 'clinicPhysicianAssignment';

  router.get('/clinics/physicians', async (_req: Request, res: Response) => {
    try {
      const rows = await CommonItem.findAll({
        where: { category: ASSIGNMENT_CATEGORY },
        order: [['createdAt', 'ASC']],
      });
      const assignments: Record<string, string> = {};
      for (const row of rows) {
        const [clinicType, userId] = String(row.value || '').split(':');
        if (!clinicType || !userId) continue;
        assignments[clinicType] = userId;
      }
      return ok(res, assignments);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put('/clinics/physicians/:clinicType', async (req: Request, res: Response) => {
    try {
      const clinicType = String(req.params.clinicType || '').trim();
      if (!clinicType) return fail(res, 400, 'clinicType is required');
      const physicianUserId = String(req.body?.physicianUserId || '').trim();

      await CommonItem.destroy({
        where: {
          category: ASSIGNMENT_CATEGORY,
          value: { [Op.like]: `${clinicType}:%` },
        },
      });

      if (physicianUserId) {
        await CommonItem.create({
          id: randomUUID(),
          category: ASSIGNMENT_CATEGORY,
          value: `${clinicType}:${physicianUserId}`,
          createdAt: nowIso(),
        });
      }

      const rows = await CommonItem.findAll({
        where: { category: ASSIGNMENT_CATEGORY },
        order: [['createdAt', 'ASC']],
      });
      const assignments: Record<string, string> = {};
      for (const row of rows) {
        const [ct, uid] = String(row.value || '').split(':');
        if (!ct || !uid) continue;
        assignments[ct] = uid;
      }
      return ok(res, assignments);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/clinics/patient/:patientId', async (req: Request, res: Response) => {
    try {
      const pid = req.params.patientId;
      const rows = await ClinicVisit.findAll({ where: { patientId: pid } });
      const docs = rows.map((r) => r.data as Record<string, unknown>);
      return ok(res, await attachClinicPatientNames(docs));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/clinics/type/:clinicType', async (req: Request, res: Response) => {
    try {
      const clinicType = req.params.clinicType;
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '10'), 10) || 10));
      const search = String(req.query.search || '').trim().toLowerCase();
      const rows = await ClinicVisit.findAll({
        where: { clinicType },
        order: [['createdAt', 'DESC']],
      });
      const docs = rows.map((r) => r.data as Record<string, unknown>);

      const withNames = await attachClinicPatientNames(docs);
      const filtered = withNames.filter((doc) => {
        if (!search) return true;
        const haystack = [
          String(doc.patientName || ''),
          String(doc.patientCode || ''),
          String(doc.status || ''),
          String(doc.clinicType || ''),
          Array.isArray(doc.diagnosis) ? doc.diagnosis.join(' ') : '',
          Array.isArray(doc.treatment) ? doc.treatment.join(' ') : '',
          JSON.stringify(doc),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(search);
      });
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

  router.get('/clinics/statistics', async (_req: Request, res: Response) => {
    try {
      return ok(res, await buildClinicStatistics());
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/clinics/date-range', async (req: Request, res: Response) => {
    try {
      const start = String(req.query.start || '').slice(0, 10);
      const end = String(req.query.end || '').slice(0, 10);
      const rows = await ClinicVisit.findAll();
      const docs = rows
        .map((r) => r.data as Record<string, unknown>)
        .filter((d) => {
          const date = String(d.visitDate || d.createdAt || '').slice(0, 10);
          return date >= start && date <= end;
        });
      return ok(res, await attachClinicPatientNames(docs));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/clinics/visit/:visitId', async (req: Request, res: Response) => {
    try {
      const row = await ClinicVisit.findByPk(req.params.visitId);
      if (!row) return fail(res, 404, 'Visit not found');
      const doc = row.data as Record<string, unknown>;
      return ok(res, {
        ...doc,
        patientName: await resolvePatientName(String(doc.patientId)),
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/clinics/visit', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const ts = nowIso();
      const visitId = randomUUID();
      const doc = { ...body, _id: visitId, visitDate: body.visitDate || ts, createdAt: ts, updatedAt: ts };
      const patientId = String(body.patientId || '').trim();
      const clinicType = String(body.clinicType || '').trim();
      if (!patientId || !clinicType) {
        return fail(res, 400, 'patientId and clinicType are required');
      }

      const existing = await ClinicVisit.findOne({
        where: { patientId, clinicType },
        order: [['createdAt', 'DESC']],
      });
      if (existing) {
        return fail(
          res,
          409,
          'Patient already has a visit in this clinic section. Update the existing visit instead.',
          { existingVisitId: existing._id },
        );
      }

      await ClinicVisit.create({
        _id: visitId,
        patientId,
        patientCode: String(body.patientCode || ''),
        clinicType,
        status: String(body.status || ''),
        data: doc,
        createdAt: ts,
      });

      if (patientId && clinicType) {
        const referralKey = getClinicReferralKey(clinicType);
        if (referralKey) {
          const adult = await AdultPatient.findOne({ where: byIdOrCode(patientId) });
          if (adult) {
            const adata = adult.data as Record<string, unknown>;
            const referrals = (adata.referrals as Record<string, boolean>) || {};
            adult.data = { ...adata, referrals: { ...referrals, [referralKey]: true }, updatedAt: ts };
            await adult.save();
          } else {
            const pediatric = await PediatricPatient.findOne({ where: byIdOrCode(patientId) });
            if (pediatric) {
              const pdata = pediatric.data as Record<string, unknown>;
              const referrals = (pdata.referrals as Record<string, boolean>) || {};
              pediatric.data = { ...pdata, referrals: { ...referrals, [referralKey]: true }, updatedAt: ts };
              await pediatric.save();
            }
          }
        }
      }

      await pushAuditLog({
        domain: 'clinics',
        action: 'create',
        entity: 'clinic-visit',
        entityId: visitId,
        actor: req.authUser,
      });
      return res.status(201).json({ success: true, data: doc, message: 'Created' });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put('/clinics/visit/:visitId', async (req: Request, res: Response) => {
    try {
      const visitId = req.params.visitId;
      const body = req.body as Record<string, unknown>;
      const row = await ClinicVisit.findByPk(visitId);
      if (!row) return fail(res, 404, 'Visit not found');

      const currentData = row.data as Record<string, unknown>;
      const merged = { ...currentData, ...body, updatedAt: nowIso() } as Record<string, unknown>;
      row.status = String(merged.status || row.status);
      row.clinicType = String(merged.clinicType || row.clinicType);
      row.data = merged;
      await row.save();

      await pushAuditLog({
        domain: 'clinics',
        action: 'update',
        entity: 'clinic-visit',
        entityId: visitId,
        actor: req.authUser,
      });
      return ok(res, merged);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/clinics/visit/:visitId', async (req: Request, res: Response) => {
    try {
      const visitId = req.params.visitId;
      const row = await ClinicVisit.findByPk(visitId);
      if (!row) return fail(res, 404, 'Visit not found');
      await row.destroy();
      await pushAuditLog({
        domain: 'clinics',
        action: 'delete',
        entity: 'clinic-visit',
        entityId: visitId,
        actor: req.authUser,
      });
      return ok(res, { deleted: true });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
