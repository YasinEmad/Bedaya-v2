import { z } from 'zod';

const medicineTypeEnum = z.enum(['Pills', 'Effervescent', 'Syrup']);

export type MedicineType = z.infer<typeof medicineTypeEnum>;

// Base schema for kind that validates type-specific fields
const baseKindSchema = z.object({
  kindName: z.string().min(1, 'Kind name is required'),
  medicineType: medicineTypeEnum,
  freeSample: z.boolean().default(false),
  warningThreshold: z.number().int().positive().optional(),
  quantity: z.number().nonnegative().default(0),
  price: z.number().nonnegative().default(0),
});

// Pills-specific schema
const pillsKindSchema = baseKindSchema.extend({
  medicineType: z.literal('Pills'),
  pillsPerStrip: z.number().int().positive('Pills per strip is required for Pills'),
  stripsPerBox: z.number().int().positive('Strips per box is required for Pills'),
  sachetsPerBox: z.never().optional(),
});

// Effervescent-specific schema
const effervecentKindSchema = baseKindSchema.extend({
  medicineType: z.literal('Effervescent'),
  sachetsPerBox: z.number().int().positive('Sachets per box is required for Effervescent'),
  pillsPerStrip: z.never().optional(),
  stripsPerBox: z.never().optional(),
});

// Syrup-specific schema
const syrupKindSchema = baseKindSchema.extend({
  medicineType: z.literal('Syrup'),
  pillsPerStrip: z.never().optional(),
  stripsPerBox: z.never().optional(),
  sachetsPerBox: z.never().optional(),
});

// Discriminated union schema that validates based on medicineType
export const kindSchema = z.discriminatedUnion('medicineType', [
  pillsKindSchema,
  effervecentKindSchema,
  syrupKindSchema,
]);

export const createKindSchema = kindSchema;

// Update schemas - partial fields for each type
const updatePillsKindSchema = baseKindSchema.partial().extend({
  medicineType: z.literal('Pills').optional(),
  pillsPerStrip: z.number().int().positive().optional(),
  stripsPerBox: z.number().int().positive().optional(),
});

const updateEffervescentKindSchema = baseKindSchema.partial().extend({
  medicineType: z.literal('Effervescent').optional(),
  sachetsPerBox: z.number().int().positive().optional(),
});

const updateSyrupKindSchema = baseKindSchema.partial().extend({
  medicineType: z.literal('Syrup').optional(),
});

// Allow any combination of optional fields
export const updateKindSchema = z.object({
  kindName: z.string().min(1).optional(),
  medicineType: medicineTypeEnum.optional(),
  freeSample: z.boolean().optional(),
  warningThreshold: z.number().int().positive().optional().nullable(),
  quantity: z.number().nonnegative().optional(),
  price: z.number().nonnegative().optional(),
  pillsPerStrip: z.number().int().positive().optional().nullable(),
  stripsPerBox: z.number().int().positive().optional().nullable(),
  sachetsPerBox: z.number().int().positive().optional().nullable(),
});

// Medicine schemas
export const medicineSchema = z.object({
  barcode: z.string().min(1, 'Barcode is required'),
  name: z.string().min(1, 'Medicine name is required'),
});

export const createMedicineSchema = medicineSchema.extend({
  kinds: z.array(kindSchema).min(1, 'Medicine must have at least one kind'),
});

export const updateMedicineSchema = z.object({
  barcode: z.string().min(1, 'Barcode is required').optional(),
  name: z.string().min(1, 'Medicine name is required').optional(),
});

// Types
export type MedicineInput = z.input<typeof medicineSchema>;
export type CreateMedicineInput = z.input<typeof createMedicineSchema>;
export type UpdateMedicineInput = z.input<typeof updateMedicineSchema>;
export type KindInput = z.input<typeof kindSchema>;
export type CreateKindInput = z.input<typeof createKindSchema>;
export type UpdateKindInput = z.input<typeof updateKindSchema>;
