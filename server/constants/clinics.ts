/** Clinic IDs used in Sidebar and clinic visits; must match client. */
export const CLINIC_IDS = [
  'internal-medicine',
  'orthopedics',
  'ophthalmology',
  'obstetrics-gynecology',
  'dermatology',
  'dental',
  'cardiology',
  'surgery',
  'ent',
  'pediatrics-clinic',
] as const;

export type ClinicId = (typeof CLINIC_IDS)[number];

export function isValidClinicId(id: string): id is ClinicId {
  return (CLINIC_IDS as readonly string[]).includes(id);
}
