import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { faker } from '@faker-js/faker';
import { Op } from 'sequelize';
import { CLINIC_IDS } from './server/constants/clinics.js';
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

type SeedProfileName = 'large_200k';

type SeedProfile = {
  adultPatients: number;
  pediatricPatients: number;
  clinicVisits: number;
  labTests: number;
  dispensing: number;
  auditLogs: number;
  medicineCount: number;
  kindsPerMedicine: number;
  batchSize: number;
};

type EntityCounter = { generated: number; inserted: number; skipped: number };
type CounterMap = Record<string, EntityCounter>;

type PatientRef = {
  id: string;
  code: string;
  name: string;
  type: 'adult' | 'pediatric';
};

type KindRef = {
  id: string;
  medicineId: string;
  medicineName: string;
  kindName: string;
};

const profiles: Record<SeedProfileName, SeedProfile> = {
  large_200k: {
    adultPatients: 40_000,
    pediatricPatients: 30_000,
    clinicVisits: 60_000,
    labTests: 40_000,
    dispensing: 20_000,
    auditLogs: 10_000,
    medicineCount: 1_200,
    kindsPerMedicine: 2,
    batchSize: 1_000,
  },
};

const counters: CounterMap = {
  users: { generated: 0, inserted: 0, skipped: 0 },
  medicines: { generated: 0, inserted: 0, skipped: 0 },
  kinds: { generated: 0, inserted: 0, skipped: 0 },
  stockMovements: { generated: 0, inserted: 0, skipped: 0 },
  adultPatients: { generated: 0, inserted: 0, skipped: 0 },
  pediatricPatients: { generated: 0, inserted: 0, skipped: 0 },
  clinicVisits: { generated: 0, inserted: 0, skipped: 0 },
  labTests: { generated: 0, inserted: 0, skipped: 0 },
  dispensing: { generated: 0, inserted: 0, skipped: 0 },
  auditLogs: { generated: 0, inserted: 0, skipped: 0 },
};

function parseArgs(argv: string[]) {
  let profile: SeedProfileName = 'large_200k';
  let dryRun = false;
  let seedRunId = process.env.SEED_RUN_ID?.trim() || '';
  let seedNumber = Number(process.env.FAKER_SEED ?? 314159);

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry') {
      dryRun = true;
      continue;
    }
    if (arg === '--profile') {
      const value = argv[i + 1] as SeedProfileName | undefined;
      if (value && value in profiles) {
        profile = value;
        i++;
      }
      continue;
    }
    if (arg === '--seed-run-id') {
      const value = argv[i + 1] || '';
      seedRunId = value.trim();
      i++;
      continue;
    }
    if (arg === '--faker-seed') {
      const value = Number(argv[i + 1]);
      if (Number.isFinite(value)) seedNumber = value;
      i++;
    }
  }

  if (!seedRunId) {
    seedRunId = `massive-${profile}-v1`;
  }

  return { profile, dryRun, seedRunId, seedNumber };
}

function toUuidFromSeed(seed: string): string {
  const hex = createHash('md5').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function chunkRange(total: number, chunkSize: number): Array<{ start: number; end: number }> {
  const chunks: Array<{ start: number; end: number }> = [];
  for (let start = 0; start < total; start += chunkSize) {
    chunks.push({ start, end: Math.min(total, start + chunkSize) });
  }
  return chunks;
}

async function findExistingIds(
  model: {
    findAll: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
  },
  idField: string,
  ids: string[],
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await model.findAll({
    attributes: [idField],
    where: { [idField]: { [Op.in]: ids } },
  });
  return new Set(rows.map((r) => String(r[idField])));
}

function logProgress(label: string, done: number, total: number) {
  const pct = total === 0 ? 100 : Math.round((done / total) * 100);
  console.log(`[${label}] ${done}/${total} (${pct}%)`);
}

async function ensureSeedUser(seedRunId: string, dryRun: boolean) {
  counters.users.generated++;
  const email = `seed.${seedRunId}@bedaya.local`;
  const existing = await User.findOne({ where: { email } });
  if (existing) {
    counters.users.skipped++;
    return;
  }
  if (dryRun) return;
  const now = new Date().toISOString();
  await User.create({
    _id: toUuidFromSeed(`user:${seedRunId}`),
    email,
    displayName: `Massive Seeder ${seedRunId}`,
    passwordHash: bcrypt.hashSync('SeedMassive!123', 10),
    clinicRoles: [...CLINIC_IDS],
    isAdmin: true,
    isGuest: false,
    createdAt: now,
    updatedAt: now,
  });
  counters.users.inserted++;
}

async function seedMedicinesAndKinds(
  profile: SeedProfile,
  seedRunId: string,
  dryRun: boolean,
): Promise<{ kinds: KindRef[]; kindBalances: Map<string, number> }> {
  const kinds: KindRef[] = [];
  const kindBalances = new Map<string, number>();
  const stockInRows: Array<Record<string, unknown>> = [];
  const medicineRows: Array<Record<string, unknown>> = [];
  const kindRows: Array<Record<string, unknown>> = [];
  const now = new Date().toISOString();
  const startStockPerKind = 220;
  const medicineTypes = ['Pills', 'Effervescent', 'Syrup'] as const;

  for (let i = 0; i < profile.medicineCount; i++) {
    counters.medicines.generated++;
    const medicineSeedKey = `${seedRunId}:medicine:${i}`;
    const medicineId = toUuidFromSeed(medicineSeedKey);
    const barcode = `MASS-${seedRunId.toUpperCase()}-MED-${String(i + 1).padStart(5, '0')}`;
    const medicineName = `${faker.commerce.productName()} ${i + 1}`;
    medicineRows.push({
      _id: medicineId,
      barcode,
      name: medicineName,
      createdAt: now,
      updatedAt: now,
    });

    for (let k = 0; k < profile.kindsPerMedicine; k++) {
      counters.kinds.generated++;
      counters.stockMovements.generated++;
      const kindSeedKey = `${seedRunId}:kind:${i}:${k}`;
      const kindId = toUuidFromSeed(kindSeedKey);
      const kindType = medicineTypes[(i + k) % medicineTypes.length];
      const kindName = `${kindType} ${faker.number.int({ min: 50, max: 1000 })}mg`;
      const price = Number(faker.number.float({ min: 5, max: 220, fractionDigits: 2 }));
      kindRows.push({
        _id: kindId,
        medicineId,
        kindName,
        medicineType: kindType,
        freeSample: false,
        warningThreshold: 10,
        quantity: startStockPerKind,
        price,
        pillsPerStrip: kindType === 'Pills' ? faker.number.int({ min: 6, max: 14 }) : null,
        stripsPerBox: kindType === 'Pills' ? faker.number.int({ min: 6, max: 14 }) : null,
        sachetsPerBox: kindType === 'Effervescent' ? faker.number.int({ min: 6, max: 24 }) : null,
        createdAt: now,
        updatedAt: now,
      });

      stockInRows.push({
        _id: toUuidFromSeed(`${seedRunId}:stock-in:${kindId}`),
        kindId,
        medicineId,
        direction: 'IN',
        quantity: startStockPerKind,
        reason: 'seed-massive-initial-stock',
        referenceType: 'seed-massive-stock-in',
        referenceId: `${seedRunId}:${kindId}`,
        createdBy: 'seed-script',
        createdAt: now,
      });

      kinds.push({ id: kindId, medicineId, medicineName, kindName });
      kindBalances.set(kindId, startStockPerKind);
    }
  }

  if (dryRun) return { kinds, kindBalances };

  const medicineChunks = chunkRange(medicineRows.length, 1_000);
  for (const { start, end } of medicineChunks) {
    const batch = medicineRows.slice(start, end);
    const ids = batch.map((row) => String(row._id));
    const existing = await findExistingIds(Medicine as unknown as { findAll: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> }, '_id', ids);
    const toInsert = batch.filter((row) => !existing.has(String(row._id)));
    counters.medicines.skipped += batch.length - toInsert.length;
    if (toInsert.length) {
      await Medicine.bulkCreate(toInsert);
      counters.medicines.inserted += toInsert.length;
    }
  }

  const kindChunks = chunkRange(kindRows.length, 1_000);
  for (const { start, end } of kindChunks) {
    const batch = kindRows.slice(start, end);
    const ids = batch.map((row) => String(row._id));
    const existing = await findExistingIds(Kind as unknown as { findAll: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> }, '_id', ids);
    const toInsert = batch.filter((row) => !existing.has(String(row._id)));
    counters.kinds.skipped += batch.length - toInsert.length;
    if (toInsert.length) {
      await Kind.bulkCreate(toInsert);
      counters.kinds.inserted += toInsert.length;
    }
  }

  const stockChunks = chunkRange(stockInRows.length, 1_000);
  for (const { start, end } of stockChunks) {
    const batch = stockInRows.slice(start, end);
    const ids = batch.map((row) => String(row._id));
    const existing = await findExistingIds(StockMovement as unknown as { findAll: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> }, '_id', ids);
    const toInsert = batch.filter((row) => !existing.has(String(row._id)));
    counters.stockMovements.skipped += batch.length - toInsert.length;
    if (toInsert.length) {
      await StockMovement.bulkCreate(toInsert);
      counters.stockMovements.inserted += toInsert.length;
    }
  }

  const dbKinds = await Kind.findAll({
    where: { _id: { [Op.in]: kinds.map((k) => k.id) } },
    attributes: ['_id', 'quantity'],
  });
  for (const row of dbKinds) {
    kindBalances.set(row._id, Number(row.quantity || 0));
  }

  return { kinds, kindBalances };
}

async function seedPatients(
  table: 'adult' | 'pediatric',
  count: number,
  seedRunId: string,
  batchSize: number,
  dryRun: boolean,
): Promise<PatientRef[]> {
  const refs: PatientRef[] = [];
  const ranges = chunkRange(count, batchSize);
  let done = 0;

  for (const { start, end } of ranges) {
    const rows: Array<Record<string, unknown>> = [];
    for (let i = start; i < end; i++) {
      const id = toUuidFromSeed(`${seedRunId}:${table}:patient:${i}`);
      const patientCodePrefix = table === 'adult' ? 'AD' : 'PD';
      const patientCode = `${patientCodePrefix}-MASS-${seedRunId.toUpperCase()}-${String(i + 1).padStart(6, '0')}`;
      const name = faker.person.fullName();
      const sex = faker.helpers.arrayElement(['M', 'F']);
      const age = table === 'adult' ? faker.number.int({ min: 18, max: 88 }) : faker.number.int({ min: 1, max: 15 });
      const createdAt = faker.date.between({
        from: new Date('2022-01-01T00:00:00.000Z'),
        to: new Date('2026-03-31T23:59:59.999Z'),
      }).toISOString();
      const seedKey = `${seedRunId}:${table}:patient:${i}`;

      rows.push({
        _id: id,
        patientCode,
        patientName: name,
        data: {
          patientCode,
          patientName: name,
          sex,
          age: String(age),
          houseNumber: `${faker.number.int({ min: 1, max: 50 })}-${faker.number.int({ min: 1, max: 500 })}`,
          mobileNumber: `01${faker.string.numeric(9)}`,
          complaints: [faker.lorem.words({ min: 1, max: 3 })],
          seedRunId,
          seedKey,
          createdAt,
          updatedAt: createdAt,
        },
        createdAt,
      });

      refs.push({
        id,
        code: patientCode,
        name,
        type: table,
      });
    }

    if (!dryRun) {
      const model = table === 'adult' ? AdultPatient : PediatricPatient;
      const entityCounter = table === 'adult' ? counters.adultPatients : counters.pediatricPatients;
      const codes = rows.map((row) => String(row.patientCode));
      const existingRows = await model.findAll({
        attributes: ['patientCode'],
        where: { patientCode: { [Op.in]: codes } },
      });
      const existingCodes = new Set(existingRows.map((r) => String(r.patientCode)));
      const toInsert = rows.filter((row) => !existingCodes.has(String(row.patientCode)));
      entityCounter.generated += rows.length;
      entityCounter.skipped += rows.length - toInsert.length;
      if (toInsert.length) {
        await model.bulkCreate(toInsert);
        entityCounter.inserted += toInsert.length;
      }
    } else {
      if (table === 'adult') counters.adultPatients.generated += rows.length;
      if (table === 'pediatric') counters.pediatricPatients.generated += rows.length;
    }

    done = end;
    logProgress(`${table}-patients`, done, count);
  }

  return refs;
}

async function seedClinicVisits(
  count: number,
  patients: PatientRef[],
  seedRunId: string,
  batchSize: number,
  dryRun: boolean,
) {
  const ranges = chunkRange(count, batchSize);
  let done = 0;
  for (const { start, end } of ranges) {
    const rows: Array<Record<string, unknown>> = [];
    for (let i = start; i < end; i++) {
      const p = patients[faker.number.int({ min: 0, max: patients.length - 1 })];
      const id = toUuidFromSeed(`${seedRunId}:clinic:${i}`);
      const createdAt = faker.date.recent({ days: 540 }).toISOString();
      const diagnosis = faker.lorem.words({ min: 1, max: 3 });
      const treatment = faker.lorem.words({ min: 1, max: 4 });
      const clinicType =
        p.type === 'pediatric'
          ? 'pediatrics-clinic'
          : faker.helpers.arrayElement([...CLINIC_IDS].filter((c) => c !== 'pediatrics-clinic'));
      const seedKey = `${seedRunId}:clinic:${i}`;
      rows.push({
        _id: id,
        patientId: p.id,
        patientCode: p.code,
        clinicType,
        status: faker.helpers.arrayElement(['pending', 'done']),
        data: {
          _id: id,
          seedRunId,
          seedKey,
          patientId: p.id,
          patientCode: p.code,
          patientName: p.name,
          clinicType,
          diagnosis: [diagnosis],
          treatmentPlan: [treatment],
          visitDate: createdAt,
          createdAt,
        },
        createdAt,
      });
    }

    counters.clinicVisits.generated += rows.length;
    if (!dryRun) {
      const ids = rows.map((row) => String(row._id));
      const existing = await findExistingIds(ClinicVisit as unknown as { findAll: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> }, '_id', ids);
      const toInsert = rows.filter((row) => !existing.has(String(row._id)));
      counters.clinicVisits.skipped += rows.length - toInsert.length;
      if (toInsert.length) {
        await ClinicVisit.bulkCreate(toInsert);
        counters.clinicVisits.inserted += toInsert.length;
      }
    }
    done = end;
    logProgress('clinic-visits', done, count);
  }
}

async function seedLabTests(
  count: number,
  patients: PatientRef[],
  seedRunId: string,
  batchSize: number,
  dryRun: boolean,
) {
  const ranges = chunkRange(count, batchSize);
  let done = 0;
  for (const { start, end } of ranges) {
    const rows: Array<Record<string, unknown>> = [];
    for (let i = start; i < end; i++) {
      const p = patients[faker.number.int({ min: 0, max: patients.length - 1 })];
      const id = toUuidFromSeed(`${seedRunId}:lab:${i}`);
      const testType = faker.helpers.arrayElement(['blood', 'urine', 'stool']);
      const createdAt = faker.date.recent({ days: 365 }).toISOString();
      const seedKey = `${seedRunId}:lab:${i}`;
      rows.push({
        _id: id,
        patientId: p.id,
        patientCode: p.code,
        testType,
        status: faker.helpers.arrayElement(['pending', 'completed']),
        data: {
          _id: id,
          seedRunId,
          seedKey,
          patientId: p.id,
          patientCode: p.code,
          patientName: p.name,
          testType,
          resultSummary: faker.lorem.sentence({ min: 4, max: 8 }),
          createdAt,
        },
        createdAt,
      });
    }
    counters.labTests.generated += rows.length;
    if (!dryRun) {
      const ids = rows.map((row) => String(row._id));
      const existing = await findExistingIds(LabTest as unknown as { findAll: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> }, '_id', ids);
      const toInsert = rows.filter((row) => !existing.has(String(row._id)));
      counters.labTests.skipped += rows.length - toInsert.length;
      if (toInsert.length) {
        await LabTest.bulkCreate(toInsert);
        counters.labTests.inserted += toInsert.length;
      }
    }
    done = end;
    logProgress('lab-tests', done, count);
  }
}

async function seedDispensingAndStockOut(
  count: number,
  patients: PatientRef[],
  kinds: KindRef[],
  kindBalances: Map<string, number>,
  seedRunId: string,
  batchSize: number,
  dryRun: boolean,
) {
  const ranges = chunkRange(count, Math.min(batchSize, 500));
  let done = 0;

  for (const { start, end } of ranges) {
    const dispensingRows: Array<Record<string, unknown>> = [];
    const stockRows: Array<Record<string, unknown>> = [];
    const localBalances = new Map<string, number>();

    for (let i = start; i < end; i++) {
      const patient = patients[faker.number.int({ min: 0, max: patients.length - 1 })];
      const kind = kinds[faker.number.int({ min: 0, max: kinds.length - 1 })];
      const quantity = faker.number.int({ min: 1, max: 6 });
      const currentBalance = Number(localBalances.get(kind.id) ?? kindBalances.get(kind.id) ?? 0);
      if (currentBalance < quantity) continue;

      const ts = faker.date.recent({ days: 250 }).toISOString();
      const seedKey = `${seedRunId}:dispensing:${i}`;
      const dispensingId = toUuidFromSeed(seedKey);
      const movementId = toUuidFromSeed(`${seedKey}:stock-out`);
      const notes = faker.datatype.boolean({ probability: 0.4 }) ? faker.lorem.sentence({ min: 5, max: 10 }) : '';

      dispensingRows.push({
        _id: dispensingId,
        patientId: patient.id,
        medicineId: kind.medicineId,
        data: {
          _id: dispensingId,
          seedRunId,
          seedKey,
          patientId: patient.id,
          patientCode: patient.code,
          patientName: patient.name,
          medicineId: kind.medicineId,
          medicineName: kind.medicineName,
          kindId: kind.id,
          kindName: kind.kindName,
          quantity,
          dispensedBy: 'pharmacy',
          dispensedAt: ts,
          notes,
          stockMovementId: movementId,
          createdAt: ts,
        },
        createdAt: ts,
      });

      stockRows.push({
        _id: movementId,
        kindId: kind.id,
        medicineId: kind.medicineId,
        direction: 'OUT',
        quantity,
        reason: 'seed-massive-dispensing',
        referenceType: 'seed-massive-dispensing',
        referenceId: dispensingId,
        createdBy: 'seed-script',
        createdAt: ts,
      });

      localBalances.set(kind.id, currentBalance - quantity);
    }

    counters.dispensing.generated += dispensingRows.length;
    counters.stockMovements.generated += stockRows.length;

    if (!dryRun && dispensingRows.length) {
      const dispIds = dispensingRows.map((row) => String(row._id));
      const existingDisp = await findExistingIds(Dispensing as unknown as { findAll: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> }, '_id', dispIds);
      const toInsertDisp = dispensingRows.filter((row) => !existingDisp.has(String(row._id)));
      const insertedDispIds = new Set(toInsertDisp.map((row) => String(row._id)));

      const toInsertStock = stockRows.filter((row) => insertedDispIds.has(String(row.referenceId)));
      const stockIds = toInsertStock.map((row) => String(row._id));
      const existingStock = await findExistingIds(StockMovement as unknown as { findAll: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> }, '_id', stockIds);
      const finalStockRows = toInsertStock.filter((row) => !existingStock.has(String(row._id)));

      counters.dispensing.skipped += dispensingRows.length - toInsertDisp.length;
      counters.stockMovements.skipped += stockRows.length - finalStockRows.length;

      if (toInsertDisp.length) {
        const tx = await Dispensing.sequelize!.transaction();
        try {
          await Dispensing.bulkCreate(toInsertDisp, { transaction: tx, ignoreDuplicates: true });
          if (finalStockRows.length) {
            await StockMovement.bulkCreate(finalStockRows, {
              transaction: tx,
              ignoreDuplicates: true,
            });
          }
          await tx.commit();
          counters.dispensing.inserted += toInsertDisp.length;
          counters.stockMovements.inserted += finalStockRows.length;
          for (const row of toInsertDisp) {
            const data = row.data as Record<string, unknown>;
            const kindId = String(data.kindId);
            const qty = Number(data.quantity || 0);
            const next = Number(kindBalances.get(kindId) ?? 0) - qty;
            kindBalances.set(kindId, next);
          }
        } catch (error) {
          await tx.rollback();
          throw error;
        }
      }
    }
    done = end;
    logProgress('dispensing', done, count);
  }
}

async function persistKindBalances(kindBalances: Map<string, number>, dryRun: boolean) {
  if (dryRun) return;
  const ids = [...kindBalances.keys()];
  const now = new Date().toISOString();
  const chunks = chunkRange(ids.length, 300);
  for (const { start, end } of chunks) {
    const tx = await Kind.sequelize!.transaction();
    try {
      const batchIds = ids.slice(start, end);
      for (const kindId of batchIds) {
        await Kind.update(
          { quantity: Number(kindBalances.get(kindId) ?? 0), updatedAt: now },
          { where: { _id: kindId }, transaction: tx },
        );
      }
      await tx.commit();
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }
}

async function seedAuditLogs(count: number, seedRunId: string, batchSize: number, dryRun: boolean) {
  const domains = ['patients', 'clinics', 'labs', 'pharmacy'];
  const ranges = chunkRange(count, batchSize);
  let done = 0;
  for (const { start, end } of ranges) {
    const rows: Array<Record<string, unknown>> = [];
    for (let i = start; i < end; i++) {
      const id = toUuidFromSeed(`${seedRunId}:audit:${i}`);
      const domain = domains[i % domains.length];
      const at = faker.date.recent({ days: 365 }).toISOString();
      rows.push({
        id,
        at,
        domain,
        action: faker.helpers.arrayElement(['create', 'update', 'sync']),
        entity: 'seed-massive',
        entityId: `${seedRunId}:${i}`,
        actorId: 'seed-script',
        actorEmail: `seed.${seedRunId}@bedaya.local`,
        actorDisplayName: 'Seed Massive Script',
        message: `[${seedRunId}] ${domain} synthetic event #${i + 1}`,
      });
    }

    counters.auditLogs.generated += rows.length;
    if (!dryRun) {
      const ids = rows.map((row) => String(row.id));
      const existing = await findExistingIds(AuditLog as unknown as { findAll: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>> }, 'id', ids);
      const toInsert = rows.filter((row) => !existing.has(String(row.id)));
      counters.auditLogs.skipped += rows.length - toInsert.length;
      if (toInsert.length) {
        await AuditLog.bulkCreate(toInsert);
        counters.auditLogs.inserted += toInsert.length;
      }
    }
    done = end;
    logProgress('audit-logs', done, count);
  }
}

function printSummary(seedRunId: string, profileName: SeedProfileName, dryRun: boolean) {
  console.log('\n=== Massive seed summary ===');
  console.log(`seedRunId=${seedRunId} profile=${profileName} dryRun=${dryRun}`);
  const rows = Object.entries(counters).map(([entity, c]) => ({
    entity,
    generated: c.generated,
    inserted: c.inserted,
    skipped: c.skipped,
  }));
  console.table(rows);
}

async function main() {
  const { profile: profileName, dryRun, seedRunId, seedNumber } = parseArgs(process.argv.slice(2));
  const profile = profiles[profileName];
  faker.seed(seedNumber);

  console.log(`Starting massive seed: profile=${profileName}, dryRun=${dryRun}, seedRunId=${seedRunId}, fakerSeed=${seedNumber}`);
  if (dryRun) {
    console.log('Dry-run mode enabled. Records are generated and counted but not written.');
  }

  await initDb();
  await ensureSeedUser(seedRunId, dryRun);

  const { kinds, kindBalances } = await seedMedicinesAndKinds(profile, seedRunId, dryRun);
  logProgress('medicines+kinds', kinds.length, kinds.length);

  const adultRefs = await seedPatients('adult', profile.adultPatients, seedRunId, profile.batchSize, dryRun);
  const pediatricRefs = await seedPatients('pediatric', profile.pediatricPatients, seedRunId, profile.batchSize, dryRun);
  const patients = [...adultRefs, ...pediatricRefs];

  await seedClinicVisits(profile.clinicVisits, patients, seedRunId, profile.batchSize, dryRun);
  await seedLabTests(profile.labTests, patients, seedRunId, profile.batchSize, dryRun);
  await seedDispensingAndStockOut(
    profile.dispensing,
    patients,
    kinds,
    kindBalances,
    seedRunId,
    profile.batchSize,
    dryRun,
  );
  await persistKindBalances(kindBalances, dryRun);
  await seedAuditLogs(profile.auditLogs, seedRunId, profile.batchSize, dryRun);
  printSummary(seedRunId, profileName, dryRun);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Massive seed failed:', error);
    process.exit(1);
  });
