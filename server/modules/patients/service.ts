import { Op } from 'sequelize';
import { genCode, nowIso } from '../../utils/http.js';
import { adultRequiredFieldsError, patientDisplayName } from '../../utils/patients.js';

export function buildPatientSearchWhere(search: string) {
  const where: Record<string, unknown> = {};
  if (search) {
    Object.assign(where, {
      [Op.or]: [
        { patientName: { [Op.iLike]: `%${search}%` } },
        { patientCode: { [Op.iLike]: `%${search}%` } },
      ],
    });
  }
  return where;
}

export function buildAdultPreview(body: Record<string, unknown>) {
  const patientCode =
    typeof body.patientCode === 'string' && body.patientCode.trim()
      ? String(body.patientCode).trim()
      : '';
  return { patientCode, preview: { ...body, patientCode } };
}

export function buildPediatricCode(body: Record<string, unknown>) {
  if (typeof body.patientCode === 'string' && body.patientCode.trim()) {
    return String(body.patientCode).trim();
  }
  return genCode('P');
}

export function validateAdultRecord(rec: Record<string, unknown>) {
  return adultRequiredFieldsError(rec);
}

export { nowIso, patientDisplayName };
