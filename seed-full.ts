import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { initDb } from './server/db/sequelize.js';
import {
  AdultPatient,
  AuditLog,
  ClinicVisit,
  Dispensing,
  Kind,
  LabTest,
  Medicine,
  PediatricPatient,
  StockMovement,
  User,
} from './server/models/index.js';
import { CLINIC_IDS } from './server/constants/clinics.js';

type Counter = { inserted: number; skipped: number; notes: number };

const counters: Record<string, Counter> = {
  users: { inserted: 0, skipped: 0, notes: 0 },
  adultPatients: { inserted: 0, skipped: 0, notes: 0 },
  pediatricPatients: { inserted: 0, skipped: 0, notes: 0 },
  medicines: { inserted: 0, skipped: 0, notes: 0 },
  kinds: { inserted: 0, skipped: 0, notes: 0 },
  stockMovements: { inserted: 0, skipped: 0, notes: 0 },
  dispensing: { inserted: 0, skipped: 0, notes: 0 },
  labs: { inserted: 0, skipped: 0, notes: 0 },
  clinics: { inserted: 0, skipped: 0, notes: 0 },
  auditLogs: { inserted: 0, skipped: 0, notes: 0 },
};

const nowIso = () => new Date().toISOString();

const seedUsers = [
  {
    email: 'seed.admin@bedaya.local',
    displayName: 'Seed Admin',
    password: 'SeedAdmin!123',
    clinicRoles: [...CLINIC_IDS],
    isAdmin: true,
    isGuest: false,
  },
  {
    email: 'seed.guest@bedaya.local',
    displayName: 'Seed Guest',
    password: 'SeedGuest!123',
    clinicRoles: ['internal-medicine', 'pediatrics-clinic'],
    isAdmin: false,
    isGuest: true,
  },
];

const adultPatientsSeed = [
  {
    patientCode: 'AD-SEED-001',
    patientName: 'Ahmed Hassan',
    sex: 'M',
    age: '47',
    houseNumber: 'A-12',
    mobileNumber: '01000000001',
    complaints: ['Hypertension'],
  },
  {
    patientCode: 'AD-SEED-002',
    patientName: 'Mona Adel',
    sex: 'F',
    age: '38',
    houseNumber: 'B-22',
    mobileNumber: '01000000002',
    complaints: ['Diabetes'],
  },
];

const pediatricPatientsSeed = [
  {
    patientCode: 'PD-SEED-001',
    patientName: 'Youssef Karim',
    sex: 'M',
    age: '6',
    houseNumber: 'P-10',
    mobileNumber: '01000000011',
    complaints: ['Fever'],
  },
  {
    patientCode: 'PD-SEED-002',
    patientName: 'Lina Samir',
    sex: 'F',
    age: '4',
    houseNumber: 'P-16',
    mobileNumber: '01000000012',
    complaints: ['Cough'],
  },
];

const medicineSeed = [
  {
    barcode: 'SEED-MED-001',
    name: 'Paracetamol',
    kinds: [
      {
        kindName: 'Tablet 500mg',
        medicineType: 'Pills' as const,
        quantity: 120,
        price: 8,
        pillsPerStrip: 10,
        stripsPerBox: 12,
      },
    ],
  },
  {
    barcode: 'SEED-MED-002',
    name: 'Amoxicillin',
    kinds: [
      {
        kindName: 'Syrup 250mg/5ml',
        medicineType: 'Syrup' as const,
        quantity: 60,
        price: 35,
      },
    ],
  },
];

async function ensureUsers() {
  for (const u of seedUsers) {
    const existing = await User.findOne({ where: { email: u.email } });
    if (existing) {
      counters.users.skipped++;
      continue;
    }
    const ts = nowIso();
    await User.create({
      _id: randomUUID(),
      email: u.email,
      displayName: u.displayName,
      passwordHash: bcrypt.hashSync(u.password, 10),
      clinicRoles: u.clinicRoles,
      isAdmin: u.isAdmin,
      isGuest: u.isGuest,
      createdAt: ts,
      updatedAt: ts,
    });
    counters.users.inserted++;
  }
}

async function ensureAdultPatients() {
  for (const p of adultPatientsSeed) {
    const existing = await AdultPatient.findOne({ where: { patientCode: p.patientCode } });
    if (existing) {
      counters.adultPatients.skipped++;
      continue;
    }
    const ts = nowIso();
    await AdultPatient.create({
      _id: randomUUID(),
      patientCode: p.patientCode,
      patientName: p.patientName,
      data: {
        ...p,
        createdAt: ts,
        updatedAt: ts,
      },
      createdAt: ts,
    });
    counters.adultPatients.inserted++;
  }
}

async function ensurePediatricPatients() {
  for (const p of pediatricPatientsSeed) {
    const existing = await PediatricPatient.findOne({ where: { patientCode: p.patientCode } });
    if (existing) {
      counters.pediatricPatients.skipped++;
      continue;
    }
    const ts = nowIso();
    await PediatricPatient.create({
      _id: randomUUID(),
      patientCode: p.patientCode,
      patientName: p.patientName,
      data: {
        ...p,
        createdAt: ts,
        updatedAt: ts,
      },
      createdAt: ts,
    });
    counters.pediatricPatients.inserted++;
  }
}

async function ensureMedicinesAndKinds() {
  for (const med of medicineSeed) {
    let medicine = await Medicine.findOne({ where: { barcode: med.barcode } });
    if (!medicine) {
      const ts = nowIso();
      medicine = await Medicine.create({
        _id: randomUUID(),
        barcode: med.barcode,
        name: med.name,
        createdAt: ts,
        updatedAt: ts,
      });
      counters.medicines.inserted++;
    } else {
      counters.medicines.skipped++;
    }

    for (const k of med.kinds) {
      const existingKind = await Kind.findOne({
        where: {
          medicineId: medicine._id,
          kindName: k.kindName,
          medicineType: k.medicineType,
        },
      });
      if (existingKind) {
        counters.kinds.skipped++;
        continue;
      }
      const ts = nowIso();
      await Kind.create({
        _id: randomUUID(),
        medicineId: medicine._id,
        kindName: k.kindName,
        medicineType: k.medicineType,
        freeSample: false,
        warningThreshold: 10,
        quantity: k.quantity,
        price: k.price,
        pillsPerStrip: (k as { pillsPerStrip?: number }).pillsPerStrip ?? null,
        stripsPerBox: (k as { stripsPerBox?: number }).stripsPerBox ?? null,
        sachetsPerBox: (k as { sachetsPerBox?: number }).sachetsPerBox ?? null,
        createdAt: ts,
        updatedAt: ts,
      });
      counters.kinds.inserted++;
    }
  }
}

async function ensureStockMovementSeed() {
  const allKinds = await Kind.findAll();
  for (const kind of allKinds) {
    const seedKey = `seed-stock-baseline:${kind._id}`;
    const existing = await StockMovement.findOne({
      where: {
        referenceType: 'seed-full',
        referenceId: seedKey,
      },
    });
    if (existing) {
      counters.stockMovements.skipped++;
      continue;
    }
    await StockMovement.create({
      _id: randomUUID(),
      kindId: kind._id,
      medicineId: kind.medicineId,
      direction: 'ADJUSTMENT',
      quantity: 0,
      reason: 'seed-baseline-noop',
      referenceType: 'seed-full',
      referenceId: seedKey,
      createdBy: 'seed-script',
      createdAt: nowIso(),
    });
    counters.stockMovements.inserted++;
  }
}

async function ensureDispensingSeed() {
  const adult = await AdultPatient.findOne({ where: { patientCode: 'AD-SEED-001' } });
  const medicine = await Medicine.findOne({ where: { barcode: 'SEED-MED-001' } });
  if (!adult || !medicine) {
    counters.dispensing.notes++;
    return;
  }
  const kind = await Kind.findOne({ where: { medicineId: medicine._id, kindName: 'Tablet 500mg' } });
  if (!kind) {
    counters.dispensing.notes++;
    return;
  }

  const seedKey = 'seed-dispensing-001';
  const existingRows = await Dispensing.findAll();
  const exists = existingRows.some((r) => {
    const data = r.data as Record<string, unknown>;
    return String(data.seedKey || '') === seedKey;
  });
  if (exists) {
    counters.dispensing.skipped++;
    return;
  }
  if (kind.quantity < 5) {
    counters.dispensing.notes++;
    return;
  }

  kind.quantity -= 5;
  kind.updatedAt = nowIso();
  await kind.save();

  const dispensingId = randomUUID();
  const ts = nowIso();
  await StockMovement.create({
    _id: randomUUID(),
    kindId: kind._id,
    medicineId: medicine._id,
    direction: 'OUT',
    quantity: 5,
    reason: 'seed-dispensing',
    referenceType: 'seed-full-dispensing',
    referenceId: seedKey,
    createdBy: 'seed-script',
    createdAt: ts,
  });
  counters.stockMovements.inserted++;

  await Dispensing.create({
    _id: dispensingId,
    patientId: adult._id,
    medicineId: medicine._id,
    data: {
      _id: dispensingId,
      seedKey,
      patientId: adult._id,
      patientCode: adult.patientCode,
      patientName: adult.patientName,
      medicineId: medicine._id,
      medicineName: medicine.name,
      kindId: kind._id,
      kindName: kind.kindName,
      quantity: 5,
      dispensedBy: 'pharmacy',
      dispensedAt: ts,
      notes: 'Seed dispensing row',
      createdAt: ts,
    },
    createdAt: ts,
  });
  counters.dispensing.inserted++;
}

async function ensureLabSeed() {
  const adult = await AdultPatient.findOne({ where: { patientCode: 'AD-SEED-001' } });
  const pediatric = await PediatricPatient.findOne({ where: { patientCode: 'PD-SEED-001' } });
  if (!adult || !pediatric) {
    counters.labs.notes++;
    return;
  }
  const target = [
    {
      seedKey: 'seed-lab-001',
      patientId: adult._id,
      patientCode: adult.patientCode,
      patientName: adult.patientName,
      testType: 'blood',
      status: 'pending',
    },
    {
      seedKey: 'seed-lab-002',
      patientId: pediatric._id,
      patientCode: pediatric.patientCode,
      patientName: pediatric.patientName,
      testType: 'urine',
      status: 'completed',
    },
  ];

  const existing = await LabTest.findAll();
  for (const row of target) {
    const exists = existing.some((r) => {
      const data = r.data as Record<string, unknown>;
      return String(data.seedKey || '') === row.seedKey;
    });
    if (exists) {
      counters.labs.skipped++;
      continue;
    }
    const ts = nowIso();
    await LabTest.create({
      _id: randomUUID(),
      patientId: row.patientId,
      patientCode: row.patientCode,
      testType: row.testType,
      status: row.status,
      data: {
        ...row,
        testDate: ts,
        createdAt: ts,
      },
      createdAt: ts,
    });
    counters.labs.inserted++;
  }
}

async function ensureClinicSeed() {
  const adult = await AdultPatient.findOne({ where: { patientCode: 'AD-SEED-002' } });
  const pediatric = await PediatricPatient.findOne({ where: { patientCode: 'PD-SEED-002' } });
  if (!adult || !pediatric) {
    counters.clinics.notes++;
    return;
  }
  const target = [
    {
      seedKey: 'seed-clinic-001',
      patientId: adult._id,
      patientCode: adult.patientCode,
      patientName: adult.patientName,
      clinicType: 'internal-medicine',
      status: 'pending',
      diagnosis: ['Hypertension'],
      treatment: ['Antihypertensive'],
    },
    {
      seedKey: 'seed-clinic-002',
      patientId: pediatric._id,
      patientCode: pediatric.patientCode,
      patientName: pediatric.patientName,
      clinicType: 'pediatrics-clinic',
      status: 'pending',
      diagnosis: ['Cough'],
      treatment: ['Syrup'],
    },
  ];
  const existing = await ClinicVisit.findAll();
  for (const row of target) {
    const exists = existing.some((r) => {
      const data = r.data as Record<string, unknown>;
      return String(data.seedKey || '') === row.seedKey;
    });
    if (exists) {
      counters.clinics.skipped++;
      continue;
    }
    const ts = nowIso();
    await ClinicVisit.create({
      _id: randomUUID(),
      patientId: row.patientId,
      patientCode: row.patientCode,
      clinicType: row.clinicType,
      status: row.status,
      data: {
        ...row,
        visitDate: ts,
        createdAt: ts,
      },
      createdAt: ts,
    });
    counters.clinics.inserted++;
  }
}

async function ensureAuditLogSeed() {
  const logs = [
    {
      key: 'seed-log-001',
      domain: 'patients',
      action: 'create',
      entity: 'seed',
      message: 'SEED patients baseline [seed-log-001]',
    },
    {
      key: 'seed-log-002',
      domain: 'pharmacy',
      action: 'create',
      entity: 'seed',
      message: 'SEED pharmacy baseline [seed-log-002]',
    },
    {
      key: 'seed-log-003',
      domain: 'labs',
      action: 'create',
      entity: 'seed',
      message: 'SEED labs baseline [seed-log-003]',
    },
    {
      key: 'seed-log-004',
      domain: 'clinics',
      action: 'create',
      entity: 'seed',
      message: 'SEED clinics baseline [seed-log-004]',
    },
  ] as const;

  for (const l of logs) {
    const existing = await AuditLog.findOne({ where: { message: l.message } });
    if (existing) {
      counters.auditLogs.skipped++;
      continue;
    }
    await AuditLog.create({
      id: randomUUID(),
      at: nowIso(),
      domain: l.domain,
      action: l.action,
      entity: l.entity,
      entityId: l.key,
      actorId: 'seed-script',
      actorEmail: 'seed@local',
      actorDisplayName: 'Seed Script',
      message: l.message,
    });
    counters.auditLogs.inserted++;
  }
}

async function printSummary() {
  const rows = Object.entries(counters).map(([name, c]) => ({
    entity: name,
    inserted: c.inserted,
    skipped: c.skipped,
    notes: c.notes,
  }));
  console.table(rows);
}

async function seedFull() {
  await initDb();
  await ensureUsers();
  await ensureAdultPatients();
  await ensurePediatricPatients();
  await ensureMedicinesAndKinds();
  await ensureStockMovementSeed();
  await ensureDispensingSeed();
  await ensureLabSeed();
  await ensureClinicSeed();
  await ensureAuditLogSeed();
  await printSummary();
}

seedFull()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Error running full seed:', error);
    process.exit(1);
  });
