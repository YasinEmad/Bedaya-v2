import { randomUUID } from 'node:crypto';
import { nowIso } from '../../utils/http.js';
import { CommonItem } from './model.js';

const COMPLAINT_CATEGORIES: Record<string, string> = {
  adult: 'adultComplaint',
  pediatric: 'pediatricComplaint',
};

export function getComplaintCategory(type: string) {
  return COMPLAINT_CATEGORIES[type];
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
