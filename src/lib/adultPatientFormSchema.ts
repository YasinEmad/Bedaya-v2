import { z } from 'zod';

const reqTrim = (message = 'Required') =>
  z.string().refine((s) => s.trim().length > 0, { message });

const optionalNumber = () =>
  z.preprocess((value) => {
    if (value === "" || value === undefined || value === null) return undefined;
    if (typeof value === "number" && Number.isNaN(value)) return undefined;
    return value;
  }, z.number().min(0).optional());

const optionalSpO2Number = () =>
  z.preprocess((value) => {
    if (value === "" || value === undefined || value === null) return undefined;
    if (typeof value === "number" && Number.isNaN(value)) return undefined;
    return value;
  }, z.number().min(0).max(100).optional());

/** Zod schema for the adult registration drawer — shared shape for RHF resolver. */
export const adultPatientFormSchema = z.object({
  houseNumber: z
    .string()
    .trim()
    .min(1, { message: "House number is required" })
    .refine((value) => /^[A-Za-z0-9\s]+$/.test(value), {
      message: "House number may contain only letters and numbers",
    }),
  code: z
    .string()
    .trim()
    .min(1, { message: "Code is required" })
    .regex(/^[0-9]+$/, { message: "Code must contain only digits" }),
  pov: z.boolean(),
  patientName: reqTrim(),
  sex: z.union([z.literal('M'), z.literal('F'), z.literal('')]),
  mobileNumber: z
    .string()
    .trim()
    .min(1, { message: "Mobile number is required" })
    .regex(/^[0-9]{11}$/, { message: "Mobile number must be exactly 11 digits" }),
  age: z.string(),
  occupation: z.string(),
  maritalStatus: z.string(),
  ifMarriedChildren: z.string(),
  ageOfYoungest: z.string(),
  educationLevel: z.string(),
  smoking: z.string(),
  smokingRate: z.string(),
  smokingType: z.string(),
  smokingOther: z.string(),
  smokingCessation: z.string(),
  smokingIfYes: z.string(),
  smokingDuration: z.string(),
  menstruation: z.string(),
  gravidaNumber: z.string(),
  abortionNumber: z.string(),
  contraception: z.string(),
  contraceptionMethod: z.array(z.string()),
  contraceptionOther: z.string(),
  complaints: z.array(z.string()),
  pastHistoryDM: z.boolean(),
  pastHistoryHTN: z.boolean(),
  pastHistoryHCV: z.boolean(),
  pastHistoryRHD: z.boolean(),
  pastHistoryOthers: z.string(),
  allergyYes: z.boolean(),
  allergyNo: z.boolean(),
  allergySpecify: z.string(),
  bloodTransfusion: z.string(),
  bloodTransfusionDuration: z.string(),
  surgicalICU: z.boolean(),
  surgicalOperation: z.boolean(),
  surgicalOperationDetails: z.string(),
  drugsAntiHTN: z.boolean(),
  drugsOralHypoglycemic: z.boolean(),
  drugsAntiepilep: z.boolean(),
  drugsAntidiuretic: z.boolean(),
  drugsOther: z.string(),
  familySimilar: z.boolean(),
  familyHTN: z.boolean(),
  familyDM: z.boolean(),
  familyOther: z.string(),
  vitalBPSystolic: optionalNumber(),
  vitalBPDiastolic: optionalNumber(),
  vitalHR: optionalNumber(),
  vitalRBS: optionalNumber(),
  vitalTemp: optionalNumber(),
  vitalSpo2: optionalSpO2Number(),
  cyanosisPeripheral: z.boolean(),
  cyanosisCentral: z.boolean(),
  jaundice: z.boolean(),
  pallor: z.boolean(),
  weight: z.string(),
  height: z.string(),
  bmi: z.string(),
  diabetesKnown: z.boolean(),
  diabetesUnknown: z.boolean(),
  referralIM: z.boolean(),
  referralCardio: z.boolean(),
  referralSurgery: z.boolean(),
  referralOphth: z.boolean(),
  referralObsGyn: z.boolean(),
  referralENT: z.boolean(),
  referralDerma: z.boolean(),
  referralOrtho: z.boolean(),
  referralDental: z.boolean(),
  referralGoHome: z.boolean(),
}).refine(
  (data) => !data.surgicalOperation || data.surgicalOperationDetails.trim().length > 0,
  {
    message: "Operation details are required when Operation is checked",
    path: ["surgicalOperationDetails"],
  }
);

export type AdultPatientFormData = z.infer<typeof adultPatientFormSchema>;
