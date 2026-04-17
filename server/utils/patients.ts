import { Op } from 'sequelize';
import { adultPatientApiSchema } from '../../shared/schemas/adultPatient.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function byIdOrCode(id: string) {
  if (UUID_RE.test(id)) return { [Op.or]: [{ patientCode: id }, { _id: id }] };
  return { patientCode: id };
}

export function patientDisplayName(rec: Record<string, unknown> | null | undefined): string | undefined {
  if (!rec) return undefined;
  const n = String(rec.patientName ?? '').trim();
  return n.length > 0 ? n : undefined;
}

export function adultRequiredFieldsError(rec: Record<string, unknown>): string | null {
  const result = adultPatientApiSchema.safeParse(rec);
  if (result.success) return null;
  return result.error.issues[0]?.message ?? 'Validation failed';
}
