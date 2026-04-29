import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { Op } from 'sequelize';
import { fail, nowIso, ok } from '../../utils/http.js';
import { pushAuditLog } from '../audit/service.js';
import { LabTest } from './model.js';
import { attachPatientNames, buildLabStatistics, validateLabFlowRules } from './service.js';

export function createLabsRouter() {
  const router = Router();

  router.get('/labs/patient/:patientId', async (req: Request, res: Response) => {
    try {
      const pid = req.params.patientId;
      const rows = await LabTest.findAll({ where: { [Op.or]: [{ patientId: pid }, { patientCode: pid }] } });
      const docs = rows.map((r) => r.data as Record<string, unknown>);
      return ok(res, await attachPatientNames(docs));
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.get('/labs/recent', async (req: Request, res: Response) => {
    try {
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '10'), 10) || 10));
      const search = String(req.query.search || '').trim().toLowerCase();
      const testType = String(req.query.testType || '').trim();
      const hasStatusFilter = typeof req.query.statusFilter === 'string';
      const statusFilterRaw = String(req.query.statusFilter || 'in').toLowerCase();
      const statusFilter: 'in' | 'out' | 'all' =
        statusFilterRaw === 'all' || statusFilterRaw === 'out' ? statusFilterRaw : 'in';
      const includeFinished = String(req.query.includeFinished || 'true').toLowerCase() !== 'false';
      const where: Record<string, unknown> = {};
      if (testType) where.testType = testType;
      if (hasStatusFilter) {
        // Explicit status filter from UI always wins over legacy includeFinished.
        if (statusFilter === 'in') {
          where.status = { [Op.notIn]: ['out', 'completed'] };
        } else if (statusFilter === 'out') {
          where.status = { [Op.in]: ['out', 'completed'] };
        }
      } else if (!includeFinished) {
        // Legacy behavior for clients that do not send statusFilter.
        where.status = { [Op.notIn]: ['out', 'completed'] };
      }

      const rows = search
        ? await LabTest.findAll({
            where,
            order: [['createdAt', 'DESC']],
          })
        : (
            await LabTest.findAndCountAll({
              where,
              order: [['createdAt', 'DESC']],
              offset: (page - 1) * limit,
              limit,
            })
          ).rows;

      const docs = rows.map((r) => r.data as Record<string, unknown>);
      const withNames = await attachPatientNames(docs);
      const sorted = withNames
        .sort((a, b) => {
          const da = new Date(String(b.testDate || b.createdAt)).getTime();
          const db2 = new Date(String(a.testDate || a.createdAt)).getTime();
          return da - db2;
        })
        .filter((doc) => {
          if (!search) return true;
          const haystack = [
            String(doc.patientName || ''),
            String(doc.patientCode || ''),
            String(doc.testType || ''),
            String(doc.status || ''),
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

  router.get('/labs/statistics', async (_req: Request, res: Response) => {
    try {
      return ok(res, await buildLabStatistics());
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.post('/labs/tests', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const patientId = String(body.patientId || '').trim();
      const testType = String(body.testType || '').trim();
      if (!patientId || !testType) {
        return fail(res, 400, 'patientId and testType are required');
      }
      const nextStatus = String(body.status || 'pending');
      const labFlowErr = await validateLabFlowRules({
        patientId,
        testType,
        nextStatus,
      });
      if (labFlowErr) {
        return fail(res, 400, labFlowErr);
      }

      const existing = await LabTest.findOne({
        where: { patientId, testType },
        order: [['createdAt', 'DESC']],
      });
      if (existing) {
        return fail(
          res,
          409,
          'Patient already has this lab test type. Update the existing test instead.',
          { existingTestId: existing._id },
        );
      }

      const ts = nowIso();
      const id = randomUUID();
      const doc = {
        ...body,
        _id: id,
        testDate: body.testDate || ts,
        status: body.status || 'pending',
        createdAt: ts,
        updatedAt: ts,
      };
      await LabTest.create({
        _id: id,
        patientId,
        patientCode: String(body.patientCode || ''),
        testType,
        status: nextStatus,
        data: doc,
        createdAt: ts,
      });
      pushAuditLog({
        domain: 'labs',
        action: 'create',
        entity: 'lab-test',
        entityId: id,
        actor: req.authUser,
      }).catch((err) => console.error('Audit log error:', err));
      return res.status(201).json({ success: true, data: doc, message: 'Created' });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.put('/labs/test/:testId', async (req: Request, res: Response) => {
    try {
      const testId = req.params.testId;
      const body = req.body as Record<string, unknown>;
      const row = await LabTest.findByPk(testId);
      if (!row) return fail(res, 404, 'Lab test not found');

      const currentData = row.data as Record<string, unknown>;
      const merged = { ...currentData, ...body, updatedAt: nowIso() } as Record<string, unknown>;
      const nextPatientId = String(merged.patientId || row.patientId || '').trim();
      const nextTestType = String(merged.testType || row.testType || '').trim();
      const nextStatus = String(merged.status || row.status || '').trim();
      const labFlowErr = await validateLabFlowRules({
        patientId: nextPatientId,
        testType: nextTestType,
        nextStatus,
        currentTestId: row._id,
      });
      if (labFlowErr) {
        return fail(res, 400, labFlowErr);
      }

      row.status = nextStatus;
      row.testType = nextTestType;
      row.data = merged;
      await row.save();

      await pushAuditLog({
        domain: 'labs',
        action: 'update',
        entity: 'lab-test',
        entityId: testId,
        actor: req.authUser,
      });
      return ok(res, merged);
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  router.delete('/labs/test/:testId', async (req: Request, res: Response) => {
    try {
      const testId = req.params.testId;
      const row = await LabTest.findByPk(testId);
      if (!row) return fail(res, 404, 'Lab test not found');
      await row.destroy();
      await pushAuditLog({
        domain: 'labs',
        action: 'delete',
        entity: 'lab-test',
        entityId: testId,
        actor: req.authUser,
      });
      return ok(res, { deleted: true });
    } catch (err) {
      return res.status(500).json({ success: false, message: String(err) });
    }
  });

  return router;
}
