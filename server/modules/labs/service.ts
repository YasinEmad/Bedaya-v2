import { Op, Sequelize } from 'sequelize';
import { attachResolvedPatientName } from '../../patientJoin.js';
import { LabTest } from './model.js';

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
