import { Op, Sequelize } from 'sequelize';
import { attachResolvedPatientName } from '../../patientJoin.js';
import { LabTest } from './model.js';

export const LAB_GATE_TEST_TYPE = 'labs';
const SPECIFIC_LAB_TYPES = ['blood', 'urine', 'stool', 'cr_urea'] as const;

function isInLikeStatus(status: string): boolean {
  return status === 'in' || status === 'pending';
}

function isOutLikeStatus(status: string): boolean {
  return status === 'out' || status === 'completed';
}

async function getLatestStatusByType(patientId: string): Promise<Map<string, string>> {
  const rows = await LabTest.findAll({ where: { patientId } });
  const latest = new Map<string, { status: string; ts: string }>();
  for (const row of rows) {
    const testType = String(row.testType || '').trim();
    if (!testType) continue;
    const data = row.data as Record<string, unknown>;
    const status = String(data.status ?? row.status ?? '').trim();
    const ts = String(data.testDate ?? data.createdAt ?? row.createdAt ?? '');
    const prev = latest.get(testType);
    if (!prev || ts > prev.ts) {
      latest.set(testType, { status, ts });
    }
  }
  return new Map([...latest.entries()].map(([k, v]) => [k, v.status]));
}

export async function validateLabFlowRules(params: {
  patientId: string;
  testType: string;
  nextStatus: string;
  currentTestId?: string;
}): Promise<string | null> {
  const { patientId, testType, nextStatus, currentTestId } = params;
  void currentTestId;
  const latestStatusByType = await getLatestStatusByType(patientId);

  // Gate: specific labs cannot be marked IN before parent "labs" is IN.
  if (SPECIFIC_LAB_TYPES.includes(testType as (typeof SPECIFIC_LAB_TYPES)[number]) && isInLikeStatus(nextStatus)) {
    const gateStatus = String(latestStatusByType.get(LAB_GATE_TEST_TYPE) ?? '');
    if (!isInLikeStatus(gateStatus)) {
      return 'Patient must be marked IN in Labs first before setting any specific lab to IN.';
    }
  }

  // Gate: parent "labs" cannot be marked OUT while any specific lab is not OUT.
  if (testType === LAB_GATE_TEST_TYPE && isOutLikeStatus(nextStatus)) {
    const openSpecificLabs: string[] = [];
    for (const t of SPECIFIC_LAB_TYPES) {
      const rowStatus = String(latestStatusByType.get(t) ?? '');
      if (!rowStatus) continue;
      if (!isOutLikeStatus(rowStatus)) {
        openSpecificLabs.push(t);
      }
    }
    if (openSpecificLabs.length > 0) {
      return `Cannot mark Labs OUT until all labs are OUT. Still open: ${openSpecificLabs.join(', ')}.`;
    }
  }

  return null;
}

export async function buildLabStatistics() {
  const totalTests = await LabTest.count();
  const pendingTests = await LabTest.count({ where: { status: 'pending' } });
  const completedTests = await LabTest.count({ where: { status: 'completed' } });

  const testsByTypeQuery = await LabTest.findAll({
    attributes: ['testType', [Sequelize.fn('COUNT', Sequelize.col('testType')), 'count']],
    where: { testType: { [Op.in]: ['blood', 'urine', 'stool', 'cr_urea'] } },
    group: 'testType',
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
      [Sequelize.fn('COUNT', '*'), 'count'],
    ],
    where: Sequelize.literal("COALESCE(data->>'testDate', createdAt) IS NOT NULL"),
    group: [Sequelize.fn('DATE', Sequelize.literal("COALESCE(data->>'testDate', createdAt)"))],
    order: [[Sequelize.fn('DATE', Sequelize.literal("COALESCE(data->>'testDate', createdAt)")), 'DESC']],
    limit: 14,
  });

  const recentActivity = recentActivityQuery.map((row: any) => ({
    date: row.get('date') as string,
    count: row.get('count') as number,
  }));

  return { totalTests, pendingTests, completedTests, testsByType, recentActivity };
}

export async function attachPatientNames(docs: Array<Record<string, unknown>>) {
  return attachResolvedPatientName(docs, (t) => String(t.patientId));
}
