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
];
export function isValidClinicId(id) {
    return CLINIC_IDS.includes(id);
}
