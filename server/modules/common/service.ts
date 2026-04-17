import { randomUUID } from 'node:crypto';
import { CLINIC_IDS, type ClinicId } from '../../constants/clinics.js';
import { nowIso } from '../../utils/http.js';
import { DEFAULT_CLINIC_DIAGNOSES } from '../../../shared/constants/clinicCatalogDefaults.js';
import { CommonItem } from './model.js';

const COMPLAINT_CATEGORIES: Record<string, string> = {
  adult: 'adultComplaint',
  pediatric: 'pediatricComplaint',
};

const CLINIC_ID_SET = new Set<string>(CLINIC_IDS);

export function getComplaintCategory(type: string) {
  return COMPLAINT_CATEGORIES[type];
}

export function categoryForClinicDiagnosis(clinicType: string) {
  if (!CLINIC_ID_SET.has(clinicType)) return null;
  return `clinicDiagnosis:${clinicType as ClinicId}`;
}

export async function listComplaints(category: string) {
  const items = await CommonItem.findAll({
    where: { category },
    order: [['value', 'ASC']],
  });
  return items.map((item) => item.value);
}

export async function createComplaint(category: string, complaint: string) {
  const [item, created] = await CommonItem.findOrCreate({
    where: { category, value: complaint },
    defaults: {
      id: randomUUID(),
      category,
      value: complaint,
      createdAt: nowIso(),
    },
  });
  return { value: item.value, created };
}

async function seedClinicDiagnosesIfMissing(category: string) {
  const count = await CommonItem.count({ where: { category } });
  if (count > 0) return;
  const defaults = DEFAULT_CLINIC_DIAGNOSES;
  const ts = nowIso();
  await Promise.all(
    defaults.map((value) =>
      CommonItem.findOrCreate({
        where: { category, value },
        defaults: {
          id: randomUUID(),
          category,
          value,
          createdAt: ts,
        },
      }),
    ),
  );
}

export async function listClinicDiagnoses(category: string) {
  await seedClinicDiagnosesIfMissing(category);
  const items = await CommonItem.findAll({
    where: { category },
    order: [['value', 'ASC']],
  });
  return items.map((item) => item.value);
}

export async function createClinicCatalogItem(category: string, value: string) {
  const [item, created] = await CommonItem.findOrCreate({
    where: { category, value },
    defaults: {
      id: randomUUID(),
      category,
      value,
      createdAt: nowIso(),
    },
  });
  return { value: item.value, created };
}

export async function deleteClinicCatalogItem(category: string, value: string) {
  const deleted = await CommonItem.destroy({
    where: { category, value },
  });
  return deleted > 0;
}
