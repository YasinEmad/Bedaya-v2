/** Must match server `server/constants/clinics.ts` and Sidebar clinic IDs. */
export const CLINIC_OPTIONS: { id: string; name: string }[] = [
  { id: 'internal-medicine', name: 'Internal Medicine' },
  { id: 'orthopedics', name: 'Orthopedics' },
  { id: 'ophthalmology', name: 'Ophthalmology' },
  { id: 'obstetrics-gynecology', name: 'Obs & Gynecology' },
  { id: 'dermatology', name: 'Dermatology' },
  { id: 'dental', name: 'Dental' },
  { id: 'cardiology', name: 'Cardiology' },
  { id: 'surgery', name: 'Surgery' },
  { id: 'ent', name: 'ENT' },
  { id: 'pediatrics-clinic', name: 'Pediatrics' },
];

export const CLINIC_IDS = CLINIC_OPTIONS.map((c) => c.id);
