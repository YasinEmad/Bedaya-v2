import { z } from 'zod';

const nonEmpty = (label: string) =>
  z.string().check(
    z.refine((s) => s.trim().length > 0, { message: `${label} is required` }),
  );

/**
 * API-level required fields for adult patient create/update.
 * Uses looseObject so the richer nested JSON the client sends passes through.
 */
export const adultPatientApiSchema = z.looseObject({
  patientCode: nonEmpty('Patient code'),
  houseNumber: nonEmpty('House number'),
  patientName: nonEmpty('Patient name'),
  sex: z.string().check(
    z.refine(
      (s) => {
        const v = s.trim().toLowerCase();
        return v === 'male' || v === 'female';
      },
      { message: 'Sex is required (male or female)' },
    ),
  ),
  mobileNumber: nonEmpty('Mobile number'),
});

export type AdultPatientApiInput = z.input<typeof adultPatientApiSchema>;
