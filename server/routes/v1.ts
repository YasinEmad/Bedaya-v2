import { Router, type Request, type Response } from 'express';
import { buildOpenApiDocument } from '../../shared/openapi.js';
import { denyGuestWrite, requireAdmin, skipAuthOrAuthenticate } from '../middleware/auth.js';
import { createAuditRouter } from '../modules/audit/index.js';
import { createAuthRouter } from '../modules/auth/index.js';
import { createClinicsRouter } from '../modules/clinics/index.js';
import { createCommonRouter } from '../modules/common/index.js';
import { createLabsRouter } from '../modules/labs/index.js';
import { createPatientsRouter } from '../modules/patients/index.js';
import { createPharmacyRouter } from '../modules/pharmacy/index.js';
import { createAdminUsersRouter } from '../modules/users/index.js';

export function createV1Router() {
  const router = Router();

  router.get('/openapi.json', (_req: Request, res: Response) => {
    res.json(buildOpenApiDocument());
  });

  router.use(skipAuthOrAuthenticate);
  router.use(denyGuestWrite);
  router.use(createAuthRouter());
  router.use('/users', requireAdmin, createAdminUsersRouter());
  router.use(createAuditRouter());
  router.use(createCommonRouter());
  router.use(createPatientsRouter());
  router.use(createLabsRouter());
  router.use(createPharmacyRouter());
  router.use(createClinicsRouter());

  return router;
}
/*
import { Router, type Request, type Response } from 'express';
import { buildOpenApiDocument } from '../../shared/openapi.js';
import { denyGuestWrite, requireAdmin, skipAuthOrAuthenticate } from '../middleware/auth.js';
import { createAuditRouter } from '../modules/audit/index.js';
import { createAuthRouter } from '../modules/auth/index.js';
import { createClinicsRouter } from '../modules/clinics/index.js';
import { createCommonRouter } from '../modules/common/index.js';
import { createLabsRouter } from '../modules/labs/index.js';
import { createPatientsRouter } from '../modules/patients/index.js';
import { createPharmacyRouter } from '../modules/pharmacy/index.js';
import { createAdminUsersRouter } from '../modules/users/index.js';

export function createV1Router() {
  const router = Router();

  router.get('/openapi.json', (_req: Request, res: Response) => {
    res.json(buildOpenApiDocument());
  });

  router.use(skipAuthOrAuthenticate);
  router.use(denyGuestWrite);
  router.use(createAuthRouter());
  router.use('/users', requireAdmin, createAdminUsersRouter());
  router.use(createAuditRouter());
  router.use(createCommonRouter());
  router.use(createPatientsRouter());
  router.use(createLabsRouter());
  router.use(createPharmacyRouter());
  router.use(createClinicsRouter());

  return router;
}
import { Router, type Request, type Response } from 'express';
import { buildOpenApiDocument } from '../../shared/openapi.js';
import { denyGuestWrite, requireAdmin, skipAuthOrAuthenticate } from '../middleware/auth.js';
import { createAuditRouter } from '../modules/audit/index.js';
import { createAuthRouter } from '../modules/auth/index.js';
import { createClinicsRouter } from '../modules/clinics/index.js';
import { createCommonRouter } from '../modules/common/index.js';
import { createLabsRouter } from '../modules/labs/index.js';
import { createPatientsRouter } from '../modules/patients/index.js';
import { createPharmacyRouter } from '../modules/pharmacy/index.js';
import { createAdminUsersRouter } from '../modules/users/index.js';

export function createV1Router() {
  const router = Router();

  router.get('/openapi.json', (_req: Request, res: Response) => {
    res.json(buildOpenApiDocument());
  });

  router.use(skipAuthOrAuthenticate);
  router.use(denyGuestWrite);
  router.use(createAuthRouter());
  router.use('/users', requireAdmin, createAdminUsersRouter());
  router.use(createAuditRouter());
  router.use(createCommonRouter());
  router.use(createPatientsRouter());
  router.use(createLabsRouter());
  router.use(createPharmacyRouter());
  router.use(createClinicsRouter());

  return router;
}
import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { Op, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize';
import sequelize from '../db/sequelize.js';
import { User } from '../models/User.js';
import { AdultPatient } from '../models/AdultPatient.js';
import { PediatricPatient } from '../models/PediatricPatient.js';
import { LabTest } from '../models/LabTest.js';
import { Medicine } from '../models/Medicine.js';
import { Kind } from '../models/Kind.js';
import { Dispensing } from '../models/Dispensing.js';
import { StockMovement } from '../models/StockMovement.js';
import { ClinicVisit } from '../models/ClinicVisit.js';
import { AuditLog as AuditLogModel } from '../models/AuditLog.js';
import { CommonItem } from '../models/CommonItem.js';
import {
  broadcastAuditLog,
  broadcastDashboardChange,
  type AuditLog,
  type AuditLogAction,
  type DashboardDomain,
} from '../realtime.js';
import { resolvePatientName, attachResolvedPatientName } from '../patientJoin.js';
import {
  skipAuthOrAuthenticate,
  denyGuestWrite,
  requireAdmin,
  type AuthUser,
} from '../middleware/auth.js';
import { registerAuthRoutes } from './authRoutes.js';
import { createUsersRouter } from './usersRoutes.js';
import { adultPatientApiSchema } from '../../shared/schemas/adultPatient.js';
import {
  createMedicineSchema,
  updateMedicineSchema,
  createKindSchema,
  updateKindSchema,
  createStockMovementSchema,
  stockMovementListQuerySchema,
} from '../../shared/schemas/medicine.js';
import { buildOpenApiDocument } from '../../shared/openapi.js';

const router = Router();

router.get('/openapi.json', (_req: Request, res: Response) => {
  res.json(buildOpenApiDocument());
});

router.use(skipAuthOrAuthenticate);
router.use(denyGuestWrite);
registerAuthRoutes(router);
router.use('/users', requireAdmin, createUsersRouter());

function ok<T>(res: Response, data: T, message = 'OK') {
  return res.json({ success: true, data, message });
}

function fail(res: Response, status: number, message: string, details?: unknown) {
  return res.status(status).json({ success: false, message, ...(details !== undefined ? { details } : {}) });
}

function nowIso() {
  return new Date().toISOString();
}

function genCode(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function byIdOrCode(id: string) {
  if (UUID_RE.test(id)) return { [Op.or]: [{ patientCode: id }, { _id: id }] };
  return { patientCode: id };
}

function patientDisplayName(rec: Record<string, unknown> | null | undefined): string | undefined {
  if (!rec) return undefined;
  const n = String(rec.patientName ?? '').trim();
  return n.length > 0 ? n : undefined;
}

function adultRequiredFieldsError(rec: Record<string, unknown>): string | null {
  const result = adultPatientApiSchema.safeParse(rec);
  if (result.success) return null;
  return result.error.issues[0]?.message ?? 'Validation failed';
}

type PushAuditOptions = {
  subjectLabel?: string;
};

async function pushAuditLog(
  domain: DashboardDomain,
  action: AuditLogAction,
  entity: string,
  entityId: string | undefined,
  actor: AuthUser | undefined,
  options?: PushAuditOptions,
) {
  let actorDisplayName: string | undefined;
  if (actor?.id) {
    const u = await User.findByPk(actor.id);
    actorDisplayName = u?.displayName;
  }
  const actorId = actor?.id ?? 'unknown';
  const actorEmail = actor?.email ?? 'unknown';
  const label = options?.subjectLabel?.trim();
  const subjectPart = label && label.length > 0 ? ` — ${label}` : '';
  const log: AuditLog = {
    id: randomUUID(),
    at: nowIso(),
    domain,
    action,
    entity,
    ...(entityId ? { entityId } : {}),
    actorId,
    actorEmail,
    ...(actorDisplayName ? { actorDisplayName } : {}),
    message: `${action.toUpperCase()} ${entity}${entityId ? ` (${entityId})` : ''}${subjectPart}`,
  };
  await AuditLogModel.create({
    id: log.id,
    at: log.at,
    domain: log.domain,
    action: log.action,
    entity: log.entity,
    entityId: entityId || null,
    actorId: log.actorId,
    actorEmail: log.actorEmail,
    actorDisplayName: actorDisplayName || null,
    message: log.message,
  });

  const count = await AuditLogModel.count();
  if (count > 1000) {
    const oldest = await AuditLogModel.findAll({
      order: [['at', 'ASC']],
      limit: count - 1000,
      attributes: ['id'],
    });
    if (oldest.length > 0) {
      await AuditLogModel.destroy({ where: { id: oldest.map((o) => o.id) } });
    }
  }

  broadcastDashboardChange(domain);
  broadcastAuditLog(log);
}

// --- Logs ---

router.get('/logs', async (req: Request, res: Response) => {
  try {
    const limit = Math.min(500, Math.max(1, parseInt(String(req.query.limit || '100'), 10) || 100));
    const logs = await AuditLogModel.findAll({ order: [['at', 'DESC']], limit });
    return ok(res, logs.map((l) => l.toJSON()));
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

// --- Common values ---

const COMPLAINT_CATEGORIES: Record<string, string> = {
  adult: 'adultComplaint',
  pediatric: 'pediatricComplaint',
};

router.get('/common/complaints/:type', async (req: Request, res: Response) => {
  try {
    const type = String(req.params.type || '');
    const category = COMPLAINT_CATEGORIES[type];
    if (!category) return fail(res, 400, 'Invalid complaint type');
    const items = await CommonItem.findAll({
      where: { category },
      order: [['value', 'ASC']],
    });
    return ok(res, items.map((item) => item.value));
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

router.post('/common/complaints/:type', async (req: Request, res: Response) => {
  try {
    const type = String(req.params.type || '');
    const category = COMPLAINT_CATEGORIES[type];
    if (!category) return fail(res, 400, 'Invalid complaint type');
    const complaint = String(req.body?.complaint ?? '').trim();
    if (!complaint) return fail(res, 400, 'Complaint text is required');

    const [item, created] = await CommonItem.findOrCreate({
      where: { category, value: complaint },
      defaults: {
        id: randomUUID(),
        category,
        value: complaint,
        createdAt: nowIso(),
      },
    });

    return res.status(created ? 201 : 200).json({ success: true, data: item.value, message: created ? 'Created' : 'Already exists' });
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

// --- Patients: adults ---

router.get('/patients/adults', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
    const search = String(req.query.search || '').trim().toLowerCase();

    const where: Record<string, unknown> = {};
    if (search) {
      Object.assign(where, {
        [Op.or]: [
          { patientName: { [Op.iLike]: `%${search}%` } },
          { patientCode: { [Op.iLike]: `%${search}%` } },
        ],
      });
    }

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
    const patientCode =
      typeof body.patientCode === 'string' && body.patientCode.trim()
        ? String(body.patientCode).trim()
        : '';
    const preview = { ...body, patientCode };
    const requiredErr = adultRequiredFieldsError(preview);
    if (requiredErr) return fail(res, 400, requiredErr);

    const existing = await AdultPatient.findOne({ where: { patientCode } });
    if (existing) return fail(res, 409, 'Duplicate patient code');

    const ts = nowIso();
    const id = randomUUID();
    const doc = { ...body, _id: id, patientCode, createdAt: ts, updatedAt: ts };

    await AdultPatient.create({
      _id: id,
      patientCode,
      patientName: String(body.patientName || ''),
      data: doc,
      createdAt: ts,
    });

    pushAuditLog('patients', 'create', 'adult-patient', patientCode || id, req.authUser, {
      subjectLabel: patientDisplayName(doc),
    }).catch(err => console.error('Audit log error:', err));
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
    const merged = { ...currentData, ...body, updatedAt: nowIso() } as Record<string, unknown>;
    const validationErr = adultRequiredFieldsError(merged);
    if (validationErr) return fail(res, 400, validationErr);

    row.patientName = String(merged.patientName || row.patientName);
    row.data = merged;
    await row.save();

    pushAuditLog('patients', 'update', 'adult-patient', patientId, req.authUser, {
      subjectLabel: patientDisplayName(merged),
    }).catch(err => console.error('Audit log error:', err));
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
    await row.destroy();
    await pushAuditLog('patients', 'delete', 'adult-patient', patientId, req.authUser, {
      subjectLabel: deletedName,
    });
    return ok(res, { deleted: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

// --- Patients: pediatrics ---

router.get('/patients/pediatrics', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
    const search = String(req.query.search || '').trim().toLowerCase();

    const where: Record<string, unknown> = {};
    if (search) {
      Object.assign(where, {
        [Op.or]: [
          { patientName: { [Op.iLike]: `%${search}%` } },
          { patientCode: { [Op.iLike]: `%${search}%` } },
        ],
      });
    }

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
    const patientCode =
      typeof body.patientCode === 'string' && body.patientCode.trim()
        ? String(body.patientCode).trim()
        : genCode('P');

    const existing = await PediatricPatient.findOne({ where: { patientCode } });
    if (existing) return fail(res, 409, 'Duplicate patient code');

    const ts = nowIso();
    const id = randomUUID();
    const doc = { ...body, _id: id, patientCode, createdAt: ts, updatedAt: ts };

    await PediatricPatient.create({
      _id: id,
      patientCode,
      patientName: String(body.patientName || ''),
      data: doc,
      createdAt: ts,
    });

    pushAuditLog('patients', 'create', 'pediatric-patient', patientCode || id, req.authUser, {
      subjectLabel: patientDisplayName(doc),
    }).catch(err => console.error('Audit log error:', err));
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
    const merged = { ...currentData, ...body, updatedAt: nowIso() } as Record<string, unknown>;

    row.patientName = String(merged.patientName || row.patientName);
    // Don't update patientCode - it's immutable after creation
    row.data = merged;
    await row.save();

    await pushAuditLog('patients', 'update', 'pediatric-patient', patientId, req.authUser, {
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
    await row.destroy();
    await pushAuditLog('patients', 'delete', 'pediatric-patient', patientId, req.authUser, {
      subjectLabel: deletedName,
    });
    return ok(res, { deleted: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

// --- Labs ---

async function buildLabStatistics() {
  const totalTests = await LabTest.count();
  const pendingTests = await LabTest.count({ where: { status: 'pending' } });
  const completedTests = await LabTest.count({ where: { status: 'completed' } });

  const testsByTypeQuery = await LabTest.findAll({
    attributes: [
      'testType',
      [Sequelize.fn('COUNT', Sequelize.col('testType')), 'count']
    ],
    where: { testType: { [Op.in]: ['blood', 'urine', 'stool', 'cr_urea'] } },
    group: 'testType'
  });

  const testsByType: Record<string, number> = { blood: 0, urine: 0, stool: 0, cr_urea: 0 };
  testsByTypeQuery.forEach((row: any) => {
    const type = row.get('testType') as string;
    const count = row.get('count') as number;
    if (type in testsByType) testsByType[type] = count;
  });

  const recentActivityQuery = await LabTest.findAll({
    attributes: [
      [Sequelize.fn('DATE', Sequelize.literal("COALESCE(data->>'testDate', createdAt)")), 'date'],
      [Sequelize.fn('COUNT', '*'), 'count']
    ],
    where: Sequelize.literal("COALESCE(data->>'testDate', createdAt) IS NOT NULL"),
    group: [Sequelize.fn('DATE', Sequelize.literal("COALESCE(data->>'testDate', createdAt)"))],
    order: [[Sequelize.fn('DATE', Sequelize.literal("COALESCE(data->>'testDate', createdAt)")), 'DESC']],
    limit: 14
  });

  const recentActivity = recentActivityQuery.map((row: any) => ({
    date: row.get('date') as string,
    count: row.get('count') as number
  }));

  return {
    totalTests,
    pendingTests,
    completedTests,
    testsByType,
    recentActivity,
  };
}

router.get('/labs/patient/:patientId', async (req: Request, res: Response) => {
  try {
    const pid = req.params.patientId;
    const rows = await LabTest.findAll({
      where: { [Op.or]: [{ patientId: pid }, { patientCode: pid }] },
    });
    const docs = rows.map((r) => r.data as Record<string, unknown>);
    return ok(res, await attachResolvedPatientName(docs, (t) => String(t.patientId)));
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

router.get('/labs/recent', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '10'), 10) || 10));
    const search = String(req.query.search || '').trim().toLowerCase();

    const rows = search
      ? await LabTest.findAll({
          order: [['createdAt', 'DESC']],
        })
      : (
          await LabTest.findAndCountAll({
            order: [['createdAt', 'DESC']],
            offset: (page - 1) * limit,
            limit,
          })
        ).rows;

    const docs = rows.map((r) => r.data as Record<string, unknown>);
    const withNames = await attachResolvedPatientName(docs, (t) => String(t.patientId));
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
      patientId: String(body.patientId || ''),
      patientCode: String(body.patientCode || ''),
      testType: String(body.testType || ''),
      status: String(body.status || 'pending'),
      data: doc,
      createdAt: ts,
    });
    pushAuditLog('labs', 'create', 'lab-test', id, req.authUser).catch(err => console.error('Audit log error:', err));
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

    row.status = String(merged.status || row.status);
    row.testType = String(merged.testType || row.testType);
    row.data = merged;
    await row.save();

    await pushAuditLog('labs', 'update', 'lab-test', testId, req.authUser);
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
    await pushAuditLog('labs', 'delete', 'lab-test', testId, req.authUser);
    return ok(res, { deleted: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

// --- Pharmacy ---

function signedMovementQuantity(direction: string, quantity: number): number {
  if (direction === 'OUT') return -Math.abs(quantity);
  return Math.abs(quantity);
}

function isThresholdActive(threshold: number | null | undefined): threshold is number {
  return typeof threshold === 'number' && Number.isFinite(threshold) && threshold >= 0;
}

async function createStockMovement(params: {
  kindId: string;
  medicineId: string;
  direction: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  reason: string;
  referenceType?: string;
  referenceId?: string;
  createdBy?: string;
  transaction?: Transaction;
}) {
  const ts = nowIso();
  return StockMovement.create(
    {
      _id: randomUUID(),
      kindId: params.kindId,
      medicineId: params.medicineId,
      direction: params.direction,
      quantity: Math.abs(params.quantity),
      reason: params.reason,
      referenceType: params.referenceType ?? null,
      referenceId: params.referenceId ?? null,
      createdBy: params.createdBy ?? null,
      createdAt: ts,
    },
    { transaction: params.transaction },
  );
}

// Medicine Management Endpoints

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

router.get('/pharmacy/medicines/:medicineId', async (req: Request, res: Response) => {
  try {
    const medicine = await Medicine.findByPk(req.params.medicineId);
    if (!medicine) return fail(res, 404, 'Medicine not found');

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

    // Check if barcode already exists
    const existing = await Medicine.findOne({ where: { barcode } });
    if (existing) return fail(res, 409, 'Barcode already exists');

    const t = await sequelize.transaction();
    try {
      const ts = nowIso();
      const medicineId = randomUUID();

      // Create medicine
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

      // Create kinds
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
      pushAuditLog('pharmacy', 'create', 'medicine', medicineId, req.authUser, {
        subjectLabel: name,
      }).catch(err => console.error('Audit log error:', err));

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

    // Check if barcode is being changed and if new barcode exists
    if (barcode && barcode !== medicine.barcode) {
      const existing = await Medicine.findOne({ where: { barcode } });
      if (existing) return fail(res, 409, 'Barcode already exists');
      medicine.barcode = barcode;
    }

    if (name) medicine.name = name;
    medicine.updatedAt = ts;
    await medicine.save();

    await pushAuditLog('pharmacy', 'update', 'medicine', req.params.medicineId, req.authUser, {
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
      // Delete kinds first
      await Kind.destroy({ where: { medicineId: medicine._id }, transaction: t });
      // Delete medicine
      await medicine.destroy({ transaction: t });
      await t.commit();

      await pushAuditLog('pharmacy', 'delete', 'medicine', req.params.medicineId, req.authUser, {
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

// Kind Management Endpoints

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

    await pushAuditLog('pharmacy', 'create', 'medicine-kind', kindId, req.authUser, {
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

    // Update all provided fields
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

    await pushAuditLog('pharmacy', 'update', 'medicine-kind', req.params.kindId, req.authUser, {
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

    // Check if this is the last kind for the medicine
    const medicine = await Medicine.findByPk(kind.medicineId);
    const kindCount = await Kind.count({ where: { medicineId: kind.medicineId } });
    if (kindCount <= 1) {
      return fail(res, 400, 'Medicine must have at least one kind');
    }

    await kind.destroy();
    await pushAuditLog('pharmacy', 'delete', 'medicine-kind', req.params.kindId, req.authUser, {
      subjectLabel: kind.kindName,
    });

    return ok(res, { deleted: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

// Stock Management

router.get('/pharmacy/kinds/:kindId/low-stock', async (req: Request, res: Response) => {
  try {
    const kind = await Kind.findByPk(req.params.kindId);
    if (!kind) return fail(res, 404, 'Kind not found');

    const isLowStock =
      isThresholdActive(kind.warningThreshold) && kind.quantity <= kind.warningThreshold;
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
    const kindIds = Array.from(
      new Set(movements.map((m) => String(m.kindId || '')).filter(Boolean))
    );
    const dispensingRefIds = Array.from(
      new Set(
        movements
          .filter((m) => {
            const rt = String(m.referenceType || '');
            return (rt === 'dispensing' || rt === 'dispensing-edit' || rt === 'dispensing-delete') && Boolean(m.referenceId);
          })
          .map((m) => String(m.referenceId))
      )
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

    const { kindId, medicineId, direction, quantity, reason, referenceId, referenceType } =
      validation.data;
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

      await pushAuditLog('pharmacy', 'create', 'stock-movement', movement._id, req.authUser, {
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

router.put('/pharmacy/kinds/:kindId/quantity', async (req: Request, res: Response) => {
  return fail(
    res,
    410,
    'Direct quantity updates are disabled. Use POST /api/v1/pharmacy/stock/movements instead.',
  );
});

// Dispensing Endpoints

function parseDispensingLine(data: Record<string, unknown>) {
  return {
    kindId: String(data.kindId || ''),
    medicineId: String(data.medicineId || ''),
    quantity: Number(data.quantity ?? 0),
    notes: data.notes,
  };
}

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
    const patientId = String(body.patientId || '');
    const patientName = String(body.patientName || '');
    const patientCode = typeof body.patientCode === 'string' && body.patientCode.trim()
      ? String(body.patientCode).trim()
      : undefined;
    const lines = body.lines as Array<Record<string, unknown>> | undefined;
    if (!patientId || !patientName || !Array.isArray(lines) || lines.length === 0) {
      return fail(res, 400, 'Invalid dispensing payload');
    }

    const t = await sequelize.transaction();
    try {
      const records = [];
      const kindIds = lines.map(l => String(l.kindId || '')).filter(id => id);
      if (kindIds.length !== lines.length) {
        await t.rollback();
        return fail(res, 400, 'Invalid kind IDs');
      }

      // Validate kinds and line quantities first.
      const kinds = await Kind.findAll({
        where: { _id: kindIds },
        transaction: t,
        lock: true
      });
      if (kinds.length !== kindIds.length) {
        await t.rollback();
        return fail(res, 404, 'Some kinds not found');
      }

      const kindMap = new Map(kinds.map(k => [k._id, k]));
      for (const line of lines) {
        const kindId = String(line.kindId || '');
        const qty = Number(line.quantity ?? 0);
        if (qty <= 0) {
          await t.rollback();
          return fail(res, 400, 'Invalid quantity');
        }
        const kind = kindMap.get(kindId);
        if (!kind) {
          await t.rollback();
          return fail(res, 404, 'Kind not found');
        }
      }

      // Get medicines
      const medicineIds = [...new Set(kinds.map(k => k.medicineId))];
      const medicines = await Medicine.findAll({
        where: { _id: medicineIds },
        transaction: t
      });
      if (medicines.length !== medicineIds.length) {
        await t.rollback();
        return fail(res, 404, 'Some medicines not found');
      }
      const medicineMap = new Map(medicines.map(m => [m._id, m]));

      const ts = nowIso();

      // Update stock and create records
      for (const line of lines) {
        const kindId = String(line.kindId || '');
        const qty = Number(line.quantity ?? 0);
        const kind = kindMap.get(kindId)!;
        const medicine = medicineMap.get(kind.medicineId)!;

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
          dispensedBy: 'pharmacy',
          dispensedAt: ts,
          notes: line.notes,
          stockMovementId: stockMovement._id,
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
        await pushAuditLog('pharmacy', 'create', 'dispensing', id, req.authUser);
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
    const nextQty = Number((req.body as { quantity?: number }).quantity);
    const nextNotes = (req.body as { notes?: unknown }).notes;
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      return fail(res, 400, 'Invalid quantity');
    }

    const t = await sequelize.transaction();
    try {
      const row = await Dispensing.findByPk(dispensingId, { transaction: t, lock: true });
      if (!row) {
        await t.rollback();
        return fail(res, 404, 'Dispensing record not found');
      }
      const data = row.data as Record<string, unknown>;
      const parsed = parseDispensingLine(data);
      if (!parsed.kindId || !parsed.medicineId || parsed.quantity <= 0) {
        await t.rollback();
        return fail(res, 400, 'Dispensing data is malformed');
      }

      const kind = await Kind.findByPk(parsed.kindId, { transaction: t, lock: true });
      if (!kind) {
        await t.rollback();
        return fail(res, 404, 'Kind not found');
      }
      const medicine = await Medicine.findByPk(parsed.medicineId, { transaction: t });
      if (!medicine) {
        await t.rollback();
        return fail(res, 404, 'Medicine not found');
      }

      const ts = nowIso();

      // Reverse the original OUT movement.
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

      // Apply the new OUT movement.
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

      const updatedData = {
        ...data,
        quantity: nextQty,
        notes: nextNotes ?? parsed.notes,
        updatedAt: ts,
        stockAdjustmentMovementIds: [reverseMovement._id, applyMovement._id],
      };
      row.data = updatedData;
      await row.save({ transaction: t });

      await t.commit();
      await pushAuditLog('pharmacy', 'update', 'dispensing', dispensingId, req.authUser);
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
      if (!parsed.kindId || !parsed.medicineId || parsed.quantity <= 0) {
        await t.rollback();
        return fail(res, 400, 'Dispensing data is malformed');
      }

      const kind = await Kind.findByPk(parsed.kindId, { transaction: t, lock: true });
      if (!kind) {
        await t.rollback();
        return fail(res, 404, 'Kind not found');
      }

      const ts = nowIso();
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

      await row.destroy({ transaction: t });
      await t.commit();
      await pushAuditLog('pharmacy', 'delete', 'dispensing', dispensingId, req.authUser);
      return ok(res, { deleted: true, restoredQuantity: parsed.quantity }, 'Dispensing removed');
    } catch (err) {
      await t.rollback();
      throw err;
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

// Statistics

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

// --- Clinics ---

async function buildClinicStatistics() {
  const visits = await ClinicVisit.findAll();
  const visitsByClinic: Record<string, number> = {};
  const dxMap = new Map<string, number>();
  const monthMap = new Map<string, number>();
  for (const v of visits) {
    const doc = v.data as Record<string, unknown>;
    const ct = String(doc.clinicType || 'unknown');
    visitsByClinic[ct] = (visitsByClinic[ct] || 0) + 1;
    const at = String(doc.visitDate || doc.createdAt || '');
    const month = at.slice(0, 7);
    if (month) monthMap.set(month, (monthMap.get(month) || 0) + 1);
    const diagnoses = Array.isArray(doc.diagnosis) ? doc.diagnosis : [];
    for (const d of diagnoses) {
      const key = String(d);
      dxMap.set(key, (dxMap.get(key) || 0) + 1);
    }
  }
  const monthlyVisits = [...monthMap.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, count]) => ({ month, count }));
  const topDiagnoses = [...dxMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([diagnosis, count]) => ({ diagnosis, count }));
  return {
    totalVisits: visits.length,
    visitsByClinic,
    monthlyVisits,
    averageWaitTime: 0,
    completionRate: visits.length ? 1 : 0,
    topDiagnoses,
  };
}

router.get('/clinics/patient/:patientId', async (req: Request, res: Response) => {
  try {
    const pid = req.params.patientId;
    const rows = await ClinicVisit.findAll({ where: { patientId: pid } });
    const docs = rows.map((r) => r.data as Record<string, unknown>);
    return ok(res, await attachResolvedPatientName(docs, (v) => String(v.patientId)));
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
    let docs = rows.map((r) => r.data as Record<string, unknown>);

    // Include referred patients
    const referralKey = getClinicReferralKey(clinicType);
    if (referralKey) {
      // Get patient IDs that already have visits
      const existingPatientIds = new Set(rows.map((r) => String((r.data as Record<string, unknown>).patientId)));

      // Get referred patients without visits
      const referredAdults = await AdultPatient.findAll({
        where: sequelize.where(
          sequelize.literal(`data -> 'referrals' ->> '${referralKey}'`),
          'true'
        ),
      });
      const referredPediatrics = await PediatricPatient.findAll({
        where: sequelize.where(
          sequelize.literal(`data -> 'referrals' ->> '${referralKey}'`),
          'true'
        ),
      });

      const referredPatients = [
        ...referredAdults.map((p) => ({ ...(p.data as Record<string, unknown>), _id: p._id, patientCode: p.patientCode, patientName: p.patientName, isAdult: true })),
        ...referredPediatrics.map((p) => ({ ...(p.data as Record<string, unknown>), _id: p._id, patientCode: p.patientCode, patientName: p.patientName, isAdult: false })),
      ].filter((p) => !existingPatientIds.has(String(p._id)));

      // Create pseudo visits for referred patients
      const referredDocs = referredPatients.map((p) => ({
        _id: `referred-${p._id}`,
        patientId: p._id,
        patientCode: p.patientCode,
        patientName: p.patientName,
        clinicType,
        status: 'referred',
        diagnosis: [],
        treatment: [],
        doctorName: '—',
        visitDate: null,
        createdAt: (p as any).createdAt,
        updatedAt: (p as any).updatedAt,
      }));

      docs = [...docs, ...referredDocs];
    }

    const withNames = await attachResolvedPatientName(docs, (v) => String(v.patientId));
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
    return ok(res, await attachResolvedPatientName(docs, (v) => String(v.patientId)));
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

function getClinicReferralKey(clinicType: string): string | null {
  const mapping: Record<string, string> = {
    'internal-medicine': 'internalMedicine',
    cardiology: 'cardiology',
    surgery: 'surgery',
    ophthalmology: 'ophthalmology',
    'obstetrics-gynecology': 'obstetricGynecology',
    dermatology: 'dermatology',
    orthopedics: 'orthopedics',
    dental: 'dental',
    ent: 'ENT',
    'pediatrics-clinic': 'pediatrics',
  };
  return mapping[clinicType] || null;
}

router.post('/clinics/visit', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const ts = nowIso();
    const visitId = randomUUID();
    const doc = { ...body, _id: visitId, visitDate: body.visitDate || ts, createdAt: ts, updatedAt: ts };
    const patientId = String(body.patientId || '');
    const clinicType = String(body.clinicType || '');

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

    await pushAuditLog('clinics', 'create', 'clinic-visit', visitId, req.authUser);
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

    await pushAuditLog('clinics', 'update', 'clinic-visit', visitId, req.authUser);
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
    await pushAuditLog('clinics', 'delete', 'clinic-visit', visitId, req.authUser);
    return ok(res, { deleted: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: String(err) });
  }
});

export function createV1Router() {
  return router;
}
*/
