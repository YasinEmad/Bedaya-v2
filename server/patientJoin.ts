import { Op } from 'sequelize';
import { AdultPatient } from './models/AdultPatient.js';
import { PediatricPatient } from './models/PediatricPatient.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function byIdOrCode(id: string) {
  if (UUID_RE.test(id)) return { [Op.or]: [{ _id: id }, { patientCode: id }] };
  return { patientCode: id };
}

export async function resolvePatientName(patientIdOrCode: string): Promise<string> {
  const key = String(patientIdOrCode);

  const adult = await AdultPatient.findOne({ where: byIdOrCode(key) });
  if (adult) {
    const name = String((adult.data as Record<string, unknown>)?.patientName ?? adult.patientName ?? '');
    if (name.trim()) return name;
  }

  const pediatric = await PediatricPatient.findOne({ where: byIdOrCode(key) });
  if (pediatric) {
    const name = String((pediatric.data as Record<string, unknown>)?.patientName ?? pediatric.patientName ?? '');
    if (name.trim()) return name;
  }

  return '';
}

export async function attachResolvedPatientName<T extends Record<string, unknown>>(
  items: T[],
  getPatientIdOrCode: (item: T) => string,
): Promise<Array<T & { patientName: string }>> {
  const ids = [...new Set(items.map(getPatientIdOrCode))];
  if (ids.length === 0) return items.map((i) => ({ ...i, patientName: '' }));

  const nameMap = new Map<string, string>();

  const uuids = ids.filter((id) => UUID_RE.test(id));
  const adultWhere =
    uuids.length > 0
      ? { [Op.or]: [{ _id: { [Op.in]: uuids } }, { patientCode: { [Op.in]: ids } }] }
      : { patientCode: { [Op.in]: ids } };
  const adults = await AdultPatient.findAll({ where: adultWhere });
  for (const a of adults) {
    const name = String((a.data as Record<string, unknown>)?.patientName ?? a.patientName ?? '');
    if (name.trim()) {
      nameMap.set(a._id, name);
      nameMap.set(String(a.patientCode), name);
    }
  }

  const remaining = ids.filter((id) => !nameMap.has(id));
  if (remaining.length > 0) {
    const remUuids = remaining.filter((id) => UUID_RE.test(id));
    const pedWhere =
      remUuids.length > 0
        ? { [Op.or]: [{ _id: { [Op.in]: remUuids } }, { patientCode: { [Op.in]: remaining } }] }
        : { patientCode: { [Op.in]: remaining } };
    const peds = await PediatricPatient.findAll({ where: pedWhere });
    for (const p of peds) {
      const name = String((p.data as Record<string, unknown>)?.patientName ?? p.patientName ?? '');
      if (name.trim()) {
        nameMap.set(p._id, name);
        nameMap.set(String(p.patientCode), name);
      }
    }
  }

  return items.map((item) => ({
    ...item,
    patientName: nameMap.get(getPatientIdOrCode(item)) || '',
  }));
}
