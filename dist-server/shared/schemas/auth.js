import { z } from 'zod';
const CLINIC_IDS = [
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
const clinicRolesSchema = z.array(z.enum(CLINIC_IDS));
export const loginSchema = z.object({
    email: z.string().check(z.refine((s) => s.trim().length > 0, { message: 'email is required' })),
    password: z.string().check(z.refine((s) => s.length > 0, { message: 'password is required' })),
});
export const bootstrapSchema = z.object({
    email: z.string().check(z.refine((s) => s.trim().length > 0, { message: 'email is required' })),
    password: z.string().check(z.refine((s) => s.length > 0, { message: 'password is required' })),
    displayName: z.string().check(z.refine((s) => s.trim().length > 0, { message: 'displayName is required' })),
    clinicRoles: clinicRolesSchema,
});
