import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { loadDb, mutateDb } from '../embeddedDb.js';
import {
  broadcastAuditLog,
  broadcastDashboardChange,
  type AuditLog,
  type AuditLogAction,
  type DashboardDomain,
} from '../realtime.js';
import { attachResolvedPatientName, resolvePatientName } from '../patientJoin.js';
import {
  skipAuthOrAuthenticate,
  denyGuestWrite,
  requireAdmin,
  type AuthUser,
} from '../middleware/auth.js';
import { registerAuthRoutes } from './authRoutes.js';
import { createUsersRouter } from './usersRoutes.js';
import { adultPatientApiSchema } from '../../shared/schemas/adultPatient.js';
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
  /** e.g. patient display name — shown in the message after the id/code */
  subjectLabel?: string;
};

function pushAuditLog(
  domain: DashboardDomain,
  action: AuditLogAction,
  entity: string,
  entityId: string | undefined,
  actor: AuthUser | undefined,
  options?: PushAuditOptions,
) {
  const dbSnapshot = loadDb();
  let actorDisplayName: string | undefined;
  if (actor?.id) {
    const u = dbSnapshot.users.find((x) => x._id === actor.id);
    actorDisplayName = u?.displayName;
  }
  const actorId = actor?.id ?? 'unknown';
  const actorEmail = actor?.email ?? 'unknown';
  const label = options?.subjectLabel?.trim();
  const subjectPart =
    label && label.length > 0 ? ` — ${label}` : '';
  /** Action summary only; user name/email live in actor* fields and are shown separately in the UI. */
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
  mutateDb((db) => {
    db.auditLogs.unshift(log);
    if (db.auditLogs.length > 1000) {
      db.auditLogs = db.auditLogs.slice(0, 1000);
    }
  });
  broadcastDashboardChange(domain);
  broadcastAuditLog(log);
}

router.get('/logs', (req: Request, res: Response) => {
  const limit = Math.min(500, Math.max(1, parseInt(String(req.query.limit || '100'), 10) || 100));
  const db = loadDb();
  return ok(res, db.auditLogs.slice(0, limit));
});

// --- Patients: adults ---

router.get('/patients/adults', (req: Request, res: Response) => {
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
  const search = String(req.query.search || '')
    .trim()
    .toLowerCase();
  const db = loadDb();
  let rows = [...db.adultPatients];
  if (search) {
    rows = rows.filter((p) => {
      const name = String(p.patientName || '').toLowerCase();
      const code = String(p.patientCode || '').toLowerCase();
      return name.includes(search) || code.includes(search);
    });
  }
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  const data = rows.slice(start, start + limit);
  return res.json({
    success: true,
    data,
    pagination: { total, page, limit, pages },
    message: 'OK',
  });
});

router.get('/patients/adults/:patientId', (req: Request, res: Response) => {
  const db = loadDb();
  const id = req.params.patientId;
  const p = db.adultPatients.find(
    (x) => x.patientCode === id || x._id === id
  );
  if (!p) return fail(res, 404, 'Patient not found');
  return ok(res, p);
});

router.post('/patients/adults', (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const patientCode =
    typeof body.patientCode === 'string' && body.patientCode.trim()
      ? String(body.patientCode).trim()
      : '';
  const preview = { ...body, patientCode };
  const requiredErr = adultRequiredFieldsError(preview);
  if (requiredErr) return fail(res, 400, requiredErr);

  let created: Record<string, unknown> | null = null;
  let duplicate = false;
  mutateDb((db) => {
    if (db.adultPatients.some((p) => p.patientCode === patientCode)) {
      duplicate = true;
      return;
    }
    const ts = nowIso();
    const doc = {
      ...body,
      _id: randomUUID(),
      patientCode,
      createdAt: ts,
      updatedAt: ts,
    };
    db.adultPatients.unshift(doc);
    autoCreateClinicVisitsForPatient(db, doc);
    created = doc;
  });
  if (duplicate) return fail(res, 409, 'Duplicate patient code');
  if (!created) return fail(res, 500, 'Failed to create patient');
  pushAuditLog('patients', 'create', 'adult-patient', String((created as any).patientCode || (created as any)._id || ''), req.authUser, {
    subjectLabel: patientDisplayName(created),
  });
  return res.status(201).json({ success: true, data: created, message: 'Created' });
});

router.put('/patients/adults/:patientId', (req: Request, res: Response) => {
  const patientId = req.params.patientId;
  const body = req.body as Record<string, unknown>;
  let updated: Record<string, unknown> | null = null;
  let validationErr: string | null = null;
  mutateDb((db) => {
    const i = db.adultPatients.findIndex(
      (p) => p.patientCode === patientId || p._id === patientId
    );
    if (i === -1) return;
    const cur = { ...db.adultPatients[i] };
    Object.assign(cur, body, { updatedAt: nowIso() });
    validationErr = adultRequiredFieldsError(cur);
    if (validationErr) return;
    db.adultPatients[i] = cur;
    autoCreateClinicVisitsForPatient(db, cur);
    updated = cur;
  });
  if (validationErr) return fail(res, 400, validationErr);
  if (!updated) return fail(res, 404, 'Patient not found');
  pushAuditLog('patients', 'update', 'adult-patient', patientId, req.authUser, {
    subjectLabel: patientDisplayName(updated),
  });
  return ok(res, updated);
});

router.delete('/patients/adults/:patientId', (req: Request, res: Response) => {
  const patientId = req.params.patientId;
  let found = false;
  let deletedName: string | undefined;
  mutateDb((db) => {
    const i = db.adultPatients.findIndex(
      (p) => p.patientCode === patientId || p._id === patientId
    );
    if (i !== -1) {
      deletedName = patientDisplayName(db.adultPatients[i] as Record<string, unknown>);
      db.adultPatients.splice(i, 1);
      found = true;
    }
  });
  if (!found) return fail(res, 404, 'Patient not found');
  pushAuditLog('patients', 'delete', 'adult-patient', patientId, req.authUser, {
    subjectLabel: deletedName,
  });
  return ok(res, { deleted: true });
});

// --- Patients: pediatrics ---

router.get('/patients/pediatrics', (req: Request, res: Response) => {
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
  const search = String(req.query.search || '')
    .trim()
    .toLowerCase();
  const db = loadDb();
  let rows = [...db.pediatricPatients];
  if (search) {
    rows = rows.filter((p) => {
      const name = String(p.patientName || '').toLowerCase();
      const code = String(p.patientCode || '').toLowerCase();
      return name.includes(search) || code.includes(search);
    });
  }
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  const data = rows.slice(start, start + limit);
  return res.json({
    success: true,
    data,
    pagination: { total, page, limit, pages },
    message: 'OK',
  });
});

router.get('/patients/pediatrics/:patientId', (req: Request, res: Response) => {
  const db = loadDb();
  const id = req.params.patientId;
  const p = db.pediatricPatients.find(
    (x) => x.patientCode === id || x._id === id
  );
  if (!p) return fail(res, 404, 'Patient not found');
  return ok(res, p);
});

router.post('/patients/pediatrics', (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  let created: Record<string, unknown> | null = null;
  let duplicate = false;
  mutateDb((db) => {
    const patientCode =
      typeof body.patientCode === 'string' && body.patientCode.trim()
        ? String(body.patientCode).trim()
        : genCode('P');
    if (db.pediatricPatients.some((p) => p.patientCode === patientCode)) {
      duplicate = true;
      return;
    }
    const ts = nowIso();
    const doc = {
      ...body,
      _id: randomUUID(),
      patientCode,
      createdAt: ts,
      updatedAt: ts,
    };
    db.pediatricPatients.unshift(doc);
    autoCreateClinicVisitsForPatient(db, doc);
    created = doc;
  });
  if (duplicate) return fail(res, 409, 'Duplicate patient code');
  if (!created) return fail(res, 500, 'Failed to create patient');
  pushAuditLog('patients', 'create', 'pediatric-patient', String((created as any).patientCode || (created as any)._id || ''), req.authUser, {
    subjectLabel: patientDisplayName(created),
  });
  return res.status(201).json({ success: true, data: created, message: 'Created' });
});

router.put('/patients/pediatrics/:patientId', (req: Request, res: Response) => {
  const patientId = req.params.patientId;
  const body = req.body as Record<string, unknown>;
  let updated: Record<string, unknown> | null = null;
  mutateDb((db) => {
    const i = db.pediatricPatients.findIndex(
      (p) => p.patientCode === patientId || p._id === patientId
    );
    if (i === -1) return;
    const cur = { ...db.pediatricPatients[i] };
    Object.assign(cur, body, { updatedAt: nowIso() });
    db.pediatricPatients[i] = cur;
    autoCreateClinicVisitsForPatient(db, cur);
    updated = cur;
  });
  if (!updated) return fail(res, 404, 'Patient not found');
  pushAuditLog('patients', 'update', 'pediatric-patient', patientId, req.authUser, {
    subjectLabel: patientDisplayName(updated),
  });
  return ok(res, updated);
});

router.delete('/patients/pediatrics/:patientId', (req: Request, res: Response) => {
  const patientId = req.params.patientId;
  let found = false;
  let deletedName: string | undefined;
  mutateDb((db) => {
    const i = db.pediatricPatients.findIndex(
      (p) => p.patientCode === patientId || p._id === patientId
    );
    if (i !== -1) {
      deletedName = patientDisplayName(db.pediatricPatients[i] as Record<string, unknown>);
      db.pediatricPatients.splice(i, 1);
      found = true;
    }
  });
  if (!found) return fail(res, 404, 'Patient not found');
  pushAuditLog('patients', 'delete', 'pediatric-patient', patientId, req.authUser, {
    subjectLabel: deletedName,
  });
  return ok(res, { deleted: true });
});

// --- Labs ---

function buildLabStatistics(db: ReturnType<typeof loadDb>) {
  const tests = db.labTests;
  const byType = { blood: 0, urine: 0, stool: 0, cr_urea: 0 };
  let pending = 0;
  let completed = 0;
  for (const t of tests) {
    const tt = String(t.testType || '');
    if (tt in byType) (byType as Record<string, number>)[tt]++;
    const st = String(t.status || '');
    if (st === 'pending') pending++;
    else if (st === 'completed') completed++;
  }
  const dayMap = new Map<string, number>();
  for (const t of tests) {
    const d = String(t.testDate || t.createdAt || '').slice(0, 10);
    if (d) dayMap.set(d, (dayMap.get(d) || 0) + 1);
  }
  const recentActivity = [...dayMap.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 14)
    .map(([date, count]) => ({ date, count }));
  return {
    totalTests: tests.length,
    pendingTests: pending,
    completedTests: completed,
    testsByType: byType,
    recentActivity,
  };
}

router.get('/labs/patient/:patientId', (req: Request, res: Response) => {
  const pid = req.params.patientId;
  const db = loadDb();
  const matches = db.labTests.filter(
    (t) => String(t.patientId) === pid || String(t.patientCode) === pid,
  );
  return ok(res, attachResolvedPatientName(db, matches, (t) => String(t.patientId)));
});

router.get('/labs/recent', (_req: Request, res: Response) => {
  const db = loadDb();
  const sorted = attachResolvedPatientName(db, [...db.labTests], (t) => String(t.patientId))
    .sort((a, b) => {
      const da = new Date(
        String((b as any).testDate || (b as any).createdAt),
      ).getTime();
      const daa = new Date(
        String((a as any).testDate || (a as any).createdAt),
      ).getTime();
      return da - daa;
    });
  return ok(res, sorted.slice(0, 50));
});

router.get('/labs/statistics', (_req: Request, res: Response) => {
  const db = loadDb();
  return ok(res, buildLabStatistics(db));
});

router.post('/labs/tests', (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const ts = nowIso();
  const doc = {
    ...body,
    _id: randomUUID(),
    testDate: body.testDate || ts,
    status: body.status || 'pending',
    createdAt: ts,
    updatedAt: ts,
  };
  mutateDb((db) => {
    db.labTests.unshift(doc);
  });
  pushAuditLog('labs', 'create', 'lab-test', String((doc as any)._id || ''), req.authUser);
  return res.status(201).json({ success: true, data: doc, message: 'Created' });
});

router.put('/labs/test/:testId', (req: Request, res: Response) => {
  const testId = req.params.testId;
  const body = req.body as Record<string, unknown>;
  let updated: Record<string, unknown> | null = null;
  mutateDb((db) => {
    const i = db.labTests.findIndex((t) => t._id === testId);
    if (i === -1) return;
    const cur = { ...db.labTests[i] };
    Object.assign(cur, body, { updatedAt: nowIso() });
    db.labTests[i] = cur;
    updated = cur;
  });
  if (!updated) return fail(res, 404, 'Lab test not found');
  pushAuditLog('labs', 'update', 'lab-test', testId, req.authUser);
  return ok(res, updated);
});

router.delete('/labs/test/:testId', (req: Request, res: Response) => {
  const testId = req.params.testId;
  let found = false;
  mutateDb((db) => {
    const i = db.labTests.findIndex((t) => t._id === testId);
    if (i !== -1) {
      db.labTests.splice(i, 1);
      found = true;
    }
  });
  if (!found) return fail(res, 404, 'Lab test not found');
  pushAuditLog('labs', 'delete', 'lab-test', testId, req.authUser);
  return ok(res, { deleted: true });
});

// --- Pharmacy ---

function buildPharmacyStatistics(db: ReturnType<typeof loadDb>) {
  const meds = db.medicines;
  let low = 0;
  for (const m of meds) {
    const stock = Number(m.stock ?? 0);
    const min = Number(m.minStock ?? 0);
    if (stock <= min) low++;
  }
  const disp = db.dispensing;
  const monthMap = new Map<string, number>();
  const medCount = new Map<string, { name: string; count: number }>();
  for (const d of disp) {
    const at = String(d.dispensedAt || d.createdAt || '');
    const month = at.slice(0, 7);
    if (month) monthMap.set(month, (monthMap.get(month) || 0) + 1);
    const mid = String(d.medicineName || 'Unknown');
    const prev = medCount.get(mid) || { name: mid, count: 0 };
    prev.count += Number(d.quantity || 1);
    medCount.set(mid, prev);
  }
  const monthlyDispensing = [...monthMap.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, count]) => ({ month, count }));
  const topMedicines = [...medCount.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((x) => ({ medicineName: x.name, dispensedCount: x.count }));
  return {
    totalMedicines: meds.length,
    lowStockMedicines: low,
    totalDispensing: disp.length,
    monthlyDispensing,
    topMedicines,
  };
}

router.get('/pharmacy/medicines', (_req: Request, res: Response) => {
  const db = loadDb();
  return ok(res, db.medicines);
});

router.get('/pharmacy/medicines/low-stock', (_req: Request, res: Response) => {
  const db = loadDb();
  const data = db.medicines.filter((m) => {
    const stock = Number(m.stock ?? 0);
    const min = Number(m.minStock ?? 0);
    return stock <= min;
  });
  return ok(res, data);
});

router.get('/pharmacy/medicines/:medicineId', (req: Request, res: Response) => {
  const db = loadDb();
  const m = db.medicines.find((x) => x._id === req.params.medicineId);
  if (!m) return fail(res, 404, 'Medicine not found');
  return ok(res, m);
});

router.post('/pharmacy/medicines', (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const ts = nowIso();
  const doc = {
    ...body,
    _id: randomUUID(),
    createdAt: ts,
    updatedAt: ts,
  };
  mutateDb((db) => {
    db.medicines.unshift(doc);
  });
  pushAuditLog('pharmacy', 'create', 'medicine', String((doc as any)._id || ''), req.authUser);
  return res.status(201).json({ success: true, data: doc, message: 'Created' });
});

router.put('/pharmacy/medicines/:medicineId/stock', (req: Request, res: Response) => {
  const medicineId = req.params.medicineId;
  const stock = Number((req.body as { stock?: number }).stock);
  if (Number.isNaN(stock)) return fail(res, 400, 'Invalid stock');
  let updated: Record<string, unknown> | null = null;
  mutateDb((db) => {
    const i = db.medicines.findIndex((m) => m._id === medicineId);
    if (i === -1) return;
    const cur = { ...db.medicines[i], stock, updatedAt: nowIso() };
    db.medicines[i] = cur;
    updated = cur;
  });
  if (!updated) return fail(res, 404, 'Medicine not found');
  pushAuditLog('pharmacy', 'update', 'medicine-stock', medicineId, req.authUser);
  return ok(res, updated);
});

router.delete('/pharmacy/medicines/:medicineId', (req: Request, res: Response) => {
  const medicineId = req.params.medicineId;
  let found = false;
  mutateDb((db) => {
    const i = db.medicines.findIndex((m) => m._id === medicineId);
    if (i !== -1) {
      db.medicines.splice(i, 1);
      found = true;
    }
  });
  if (!found) return fail(res, 404, 'Medicine not found');
  pushAuditLog('pharmacy', 'delete', 'medicine', medicineId, req.authUser);
  return ok(res, { deleted: true });
});

router.get('/pharmacy/dispensing/history', (_req: Request, res: Response) => {
  const db = loadDb();
  const sorted = attachResolvedPatientName(db, [...db.dispensing], (r) => String(r.patientId))
    .sort((a, b) => {
      const da = new Date(
        String((b as any).dispensedAt || (b as any).createdAt),
      ).getTime();
      const daa = new Date(
        String((a as any).dispensedAt || (a as any).createdAt),
      ).getTime();
      return da - daa;
    });
  return ok(res, sorted);
});

router.get('/pharmacy/statistics', (_req: Request, res: Response) => {
  const db = loadDb();
  return ok(res, buildPharmacyStatistics(db));
});

router.post('/pharmacy/dispensing', (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const medicineId = String(body.medicineId || '');
  const qty = Number(body.quantity ?? 0);
  if (!medicineId || qty <= 0) return fail(res, 400, 'Invalid dispensing payload');
  const ts = nowIso();
  let record: Record<string, unknown> | null = null;
  let err: 'NO_MED' | 'LOW_STOCK' | null = null;
  mutateDb((db) => {
    const mi = db.medicines.findIndex((m) => m._id === medicineId);
    if (mi === -1) {
      err = 'NO_MED';
      return;
    }
    const med = { ...db.medicines[mi] };
    const stock = Number(med.stock ?? 0);
    if (stock < qty) {
      err = 'LOW_STOCK';
      return;
    }
    med.stock = stock - qty;
    med.updatedAt = ts;
    db.medicines[mi] = med;
    record = {
      _id: randomUUID(),
      patientId: body.patientId,
      patientName: body.patientName,
      patientCode:
        typeof body.patientCode === 'string' && body.patientCode.trim()
          ? String(body.patientCode).trim()
          : undefined,
      medicineId,
      medicineName: med.name || 'Medicine',
      quantity: qty,
      dosage: body.dosage,
      instructions: body.instructions,
      dispensedBy: 'pharmacy',
      dispensedAt: ts,
      notes: body.notes,
      createdAt: ts,
    };
    db.dispensing.unshift(record);
  });
  if (err === 'NO_MED') return fail(res, 404, 'Medicine not found');
  if (err === 'LOW_STOCK') return fail(res, 400, 'Insufficient stock');
  if (!record) return fail(res, 500, 'Dispense failed');
  pushAuditLog('pharmacy', 'create', 'dispensing', String((record as any)._id || ''), req.authUser);
  return res.status(201).json({ success: true, data: record, message: 'Dispensed' });
});

// --- Clinics ---

function buildClinicStatistics(db: ReturnType<typeof loadDb>) {
  const visits = db.clinicVisits;
  const visitsByClinic: Record<string, number> = {};
  const dxMap = new Map<string, number>();
  const monthMap = new Map<string, number>();
  for (const v of visits) {
    const ct = String(v.clinicType || 'unknown');
    visitsByClinic[ct] = (visitsByClinic[ct] || 0) + 1;
    const at = String(v.visitDate || v.createdAt || '');
    const month = at.slice(0, 7);
    if (month) monthMap.set(month, (monthMap.get(month) || 0) + 1);
    const diagnoses = Array.isArray(v.diagnosis) ? v.diagnosis : [];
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

router.get('/clinics/patient/:patientId', (req: Request, res: Response) => {
  const pid = req.params.patientId;
  const db = loadDb();
  const matches = db.clinicVisits.filter((v) => String(v.patientId) === pid);
  return ok(res, attachResolvedPatientName(db, matches, (v) => String(v.patientId)));
});

router.get('/clinics/type/:clinicType', (req: Request, res: Response) => {
  const clinicType = req.params.clinicType;
  const db = loadDb();
  const matches = db.clinicVisits.filter((v) => String(v.clinicType) === clinicType);
  const result = attachResolvedPatientName(db, matches, (v) => String(v.patientId));
  return ok(res, result);
});

router.get('/clinics/statistics', (_req: Request, res: Response) => {
  const db = loadDb();
  return ok(res, buildClinicStatistics(db));
});

router.get('/clinics/date-range', (req: Request, res: Response) => {
  const start = String(req.query.start || '');
  const end = String(req.query.end || '');
  const db = loadDb();
  const matches = db.clinicVisits.filter((v) => {
    const d = String(v.visitDate || v.createdAt || '').slice(0, 10);
    return d >= start.slice(0, 10) && d <= end.slice(0, 10);
  });
  return ok(res, attachResolvedPatientName(db, matches, (v) => String(v.patientId)));
});

router.get('/clinics/visit/:visitId', (req: Request, res: Response) => {
  const db = loadDb();
  const v = db.clinicVisits.find((x) => x._id === req.params.visitId);
  if (!v) return fail(res, 404, 'Visit not found');
  return ok(res, {
    ...v,
    patientName: resolvePatientName(db, String(v.patientId)),
  });
});

// Helper function to map clinic types to referral field names
function getClinicReferralField(clinicType: string, isAdult: boolean): string | null {
  if (isAdult) {
    const adultMapping: Record<string, string> = {
      'internal-medicine': 'referralIM',
      'cardiology': 'referralCardio',
      'surgery': 'referralSurgery',
      'ophthalmology': 'referralOphth',
      'obstetrics-gynecology': 'referralObsGyn',
      'ent': 'referralENT',
      'dermatology': 'referralDerma',
      'orthopedics': 'referralOrtho',
      'dental': 'referralDental',
    };
    return adultMapping[clinicType] || null;
  } else {
    const pediatricMapping: Record<string, string> = {
      'cardiology': 'referralCardio',
      'surgery': 'referralSurgery',
      'ophthalmology': 'referralOphthalmology',
      'ent': 'referralENT',
      'dermatology': 'referralDerma',
      'orthopedics': 'referralOrtho',
      'dental': 'referralDental',
      'obstetrics-gynecology': 'referralGyn',
      'internal-medicine': 'referralIM',
    };
    return pediatricMapping[clinicType] || null;
  }
}

function referralKeyToClinicType(key: string): string | null {
  const map: Record<string, string> = {
    internalMedicine: 'internal-medicine',
    cardiology: 'cardiology',
    surgery: 'surgery',
    ophthalmology: 'ophthalmology',
    obstetricGynecology: 'obstetrics-gynecology',
    ENT: 'ent',
    dermatology: 'dermatology',
    orthopedics: 'orthopedics',
    dental: 'dental',
    pediatrics: 'pediatrics-clinic',
  };
  return map[key] || null;
}

function autoCreateClinicVisitsForPatient(db: any, patient: any) {
  const referralData = patient.referrals || {};
  const patientId = String(patient._id || '');
  const patientCode = String(patient.patientCode || '');
  const patientName = String(patient.patientName || '');
  const ts = nowIso();

  Object.entries(referralData).forEach(([key, value]) => {
    if (value !== true) return;
    const clinicType = referralKeyToClinicType(key);
    if (!clinicType) return;

    const existingVisit = db.clinicVisits.find(
      (v: any) =>
        String(v.patientId) === patientId &&
        v.clinicType === clinicType &&
        v.status === 'referred'
    );
    if (existingVisit) return;

    const visit = {
      _id: randomUUID(),
      patientId,
      patientCode,
      patientName,
      clinicType,
      diagnosis: [],
      treatment: [],
      medications: [],
      doctorName: 'Referral',
      status: 'referred',
      visitDate: ts,
      createdAt: ts,
      updatedAt: ts,
    };
    db.clinicVisits.unshift(visit);
  });
}


router.post('/clinics/visit', (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const ts = nowIso();
  const doc = {
    ...body,
    _id: randomUUID(),
    visitDate: body.visitDate || ts,
    createdAt: ts,
    updatedAt: ts,
  };
  
  const patientId = String(body.patientId || '');
  const clinicType = String(body.clinicType || '');
  
  mutateDb((db) => {
    db.clinicVisits.unshift(doc);
    
    // Auto-register patient in the clinic
    if (patientId && clinicType) {
      // Try to find in adult patients first
      let adultIndex = db.adultPatients.findIndex((p) => p._id === patientId || p.patientCode === patientId);
      if (adultIndex !== -1) {
        const referralField = getClinicReferralField(clinicType, true);
        if (referralField) {
          (db.adultPatients[adultIndex] as Record<string, unknown>)[referralField] = true;
          db.adultPatients[adultIndex].updatedAt = ts;
        }
        return;
      }
      
      // Try to find in pediatric patients
      let pediatricIndex = db.pediatricPatients.findIndex((p) => p._id === patientId || p.patientCode === patientId);
      if (pediatricIndex !== -1) {
        const referralField = getClinicReferralField(clinicType, false);
        if (referralField) {
          (db.pediatricPatients[pediatricIndex] as Record<string, unknown>)[referralField] = true;
          db.pediatricPatients[pediatricIndex].updatedAt = ts;
        }
      }
    }
  });
  pushAuditLog('clinics', 'create', 'clinic-visit', String((doc as any)._id || ''), req.authUser);
  return res.status(201).json({ success: true, data: doc, message: 'Created' });
});

router.put('/clinics/visit/:visitId', (req: Request, res: Response) => {
  const visitId = req.params.visitId;
  const body = req.body as Record<string, unknown>;
  let updated: Record<string, unknown> | null = null;
  mutateDb((db) => {
    const i = db.clinicVisits.findIndex((v) => v._id === visitId);
    if (i === -1) return;
    const cur = { ...db.clinicVisits[i] };
    Object.assign(cur, body, { updatedAt: nowIso() });
    db.clinicVisits[i] = cur;
    updated = cur;
  });
  if (!updated) return fail(res, 404, 'Visit not found');
  pushAuditLog('clinics', 'update', 'clinic-visit', visitId, req.authUser);
  return ok(res, updated);
});

router.delete('/clinics/visit/:visitId', (req: Request, res: Response) => {
  const visitId = req.params.visitId;
  let found = false;
  mutateDb((db) => {
    const i = db.clinicVisits.findIndex((v) => v._id === visitId);
    if (i !== -1) {
      db.clinicVisits.splice(i, 1);
      found = true;
    }
  });
  if (!found) return fail(res, 404, 'Visit not found');
  pushAuditLog('clinics', 'delete', 'clinic-visit', visitId, req.authUser);
  return ok(res, { deleted: true });
});

export function createV1Router() {
  return router;
}
