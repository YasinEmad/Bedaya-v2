import { AdultPatient } from '../../models/AdultPatient.js';
import { ClinicVisit } from '../../models/ClinicVisit.js';
import { Dispensing } from '../../models/Dispensing.js';
import { Kind } from '../../models/Kind.js';
import { LabTest } from '../../models/LabTest.js';
import { Medicine } from '../../models/Medicine.js';
import { PediatricPatient } from '../../models/PediatricPatient.js';
import { StockMovement } from '../../models/StockMovement.js';
import { AuditLog } from '../../models/AuditLog.js';
import { FormTelemetry } from '../../models/FormTelemetry.js';
import { User } from '../../models/User.js';

/**
 * Field types drive which operators are exposed in the UI and how values are coerced.
 * `auto` lets the engine inspect the actual value at runtime (good for JSONB paths).
 */
export type FieldType = 'string' | 'number' | 'boolean' | 'date' | 'array' | 'auto';

export type EntityKey =
  | 'adult_patients'
  | 'pediatric_patients'
  | 'clinic_visits'
  | 'lab_tests'
  | 'dispensing'
  | 'medicines'
  | 'kinds'
  | 'stock_movements'
  | 'audit_logs'
  | 'form_telemetry'
  | 'users';

export type FieldDescriptor = {
  /** Path inside the entity row (e.g. "patientCode" or "data.patientName" or "data.vitalBPSystolic"). */
  path: string;
  /** Human readable label shown in the UI. */
  label: string;
  type: FieldType;
  /** Group label so the UI can collapse related fields ("Demographics", "Vitals", ...) */
  group?: string;
  /** Optional list of preset values to show as autocomplete (e.g. clinic types). */
  enum?: string[];
};

export type RelationshipDescriptor = {
  key: string;
  label: string;
  /** The related entity to join. */
  to: EntityKey;
  /** Field on the source entity used to match. */
  from: string;
  /** Field on the target entity used to match. */
  toField: string;
  /** When true the join also tries `patientCode` for tolerance. Convenience wrapper. */
  alsoMatchPatientCode?: boolean;
};

export type EntityDescriptor = {
  key: EntityKey;
  label: string;
  /** Field used as the date for "convoy day" / range filters when no explicit date filter is provided. */
  defaultDateField: string;
  /** Curated, well-known fields surfaced first in the picker. */
  fields: FieldDescriptor[];
  relationships: RelationshipDescriptor[];
};

const REFERRAL_FIELDS: FieldDescriptor[] = [
  { path: 'data.referralIM', label: 'Referred → Internal Medicine', type: 'boolean', group: 'Referrals' },
  { path: 'data.referralCardio', label: 'Referred → Cardiology', type: 'boolean', group: 'Referrals' },
  { path: 'data.referralSurgery', label: 'Referred → Surgery', type: 'boolean', group: 'Referrals' },
  { path: 'data.referralOphth', label: 'Referred → Ophthalmology', type: 'boolean', group: 'Referrals' },
  { path: 'data.referralObsGyn', label: 'Referred → Obs & Gyn', type: 'boolean', group: 'Referrals' },
  { path: 'data.referralENT', label: 'Referred → ENT', type: 'boolean', group: 'Referrals' },
  { path: 'data.referralDerma', label: 'Referred → Dermatology', type: 'boolean', group: 'Referrals' },
  { path: 'data.referralOrtho', label: 'Referred → Orthopedics', type: 'boolean', group: 'Referrals' },
  { path: 'data.referralDental', label: 'Referred → Dental', type: 'boolean', group: 'Referrals' },
  { path: 'data.referralGoHome', label: 'Referred → Go Home', type: 'boolean', group: 'Referrals' },
];

const ADULT_FIELDS: FieldDescriptor[] = [
  { path: '_id', label: 'ID', type: 'string', group: 'Identity' },
  { path: 'patientCode', label: 'Patient Code', type: 'string', group: 'Identity' },
  { path: 'patientName', label: 'Patient Name', type: 'string', group: 'Identity' },
  { path: 'createdAt', label: 'Created At', type: 'date', group: 'Identity' },

  { path: 'data.houseNumber', label: 'House Number', type: 'string', group: 'Demographics' },
  { path: 'data.code', label: 'Code', type: 'string', group: 'Demographics' },
  { path: 'data.pov', label: 'POV', type: 'boolean', group: 'Demographics' },
  { path: 'data.sex', label: 'Sex', type: 'string', group: 'Demographics', enum: ['M', 'F'] },
  { path: 'data.age', label: 'Age', type: 'number', group: 'Demographics' },
  { path: 'data.mobileNumber', label: 'Mobile Number', type: 'string', group: 'Demographics' },
  { path: 'data.occupation', label: 'Occupation', type: 'string', group: 'Demographics' },
  { path: 'data.maritalStatus', label: 'Marital Status', type: 'string', group: 'Demographics' },
  { path: 'data.educationLevel', label: 'Education Level', type: 'string', group: 'Demographics' },

  { path: 'data.complaints', label: 'Complaints', type: 'array', group: 'Complaints' },

  { path: 'data.pastHistoryDM', label: 'PMH: DM', type: 'boolean', group: 'Past Medical History' },
  { path: 'data.pastHistoryHTN', label: 'PMH: HTN', type: 'boolean', group: 'Past Medical History' },
  { path: 'data.pastHistoryHCV', label: 'PMH: HCV', type: 'boolean', group: 'Past Medical History' },
  { path: 'data.pastHistoryRHD', label: 'PMH: RHD', type: 'boolean', group: 'Past Medical History' },
  { path: 'data.pastHistoryOthers', label: 'PMH: Others', type: 'string', group: 'Past Medical History' },

  { path: 'data.allergyYes', label: 'Allergy: Yes', type: 'boolean', group: 'Allergies & Drugs' },
  { path: 'data.allergySpecify', label: 'Allergy Details', type: 'string', group: 'Allergies & Drugs' },
  { path: 'data.drugsAntiHTN', label: 'Drug: Anti-HTN', type: 'boolean', group: 'Allergies & Drugs' },
  { path: 'data.drugsOralHypoglycemic', label: 'Drug: Oral Hypoglycemic', type: 'boolean', group: 'Allergies & Drugs' },
  { path: 'data.drugsAntiepilep', label: 'Drug: Anti-Epileptic', type: 'boolean', group: 'Allergies & Drugs' },
  { path: 'data.drugsAntidiuretic', label: 'Drug: Anti-Diuretic', type: 'boolean', group: 'Allergies & Drugs' },
  { path: 'data.drugsOther', label: 'Drug: Other', type: 'string', group: 'Allergies & Drugs' },

  { path: 'data.smoking', label: 'Smoking', type: 'string', group: 'Lifestyle' },
  { path: 'data.smokingRate', label: 'Smoking Rate', type: 'string', group: 'Lifestyle' },
  { path: 'data.smokingType', label: 'Smoking Type', type: 'string', group: 'Lifestyle' },
  { path: 'data.smokingDuration', label: 'Smoking Duration', type: 'string', group: 'Lifestyle' },

  { path: 'data.familySimilar', label: 'Family: Similar', type: 'boolean', group: 'Family History' },
  { path: 'data.familyHTN', label: 'Family: HTN', type: 'boolean', group: 'Family History' },
  { path: 'data.familyDM', label: 'Family: DM', type: 'boolean', group: 'Family History' },
  { path: 'data.familyOther', label: 'Family: Other', type: 'string', group: 'Family History' },

  { path: 'data.vitalBPSystolic', label: 'BP Systolic', type: 'number', group: 'Vitals' },
  { path: 'data.vitalBPDiastolic', label: 'BP Diastolic', type: 'number', group: 'Vitals' },
  { path: 'data.vitalHR', label: 'Heart Rate', type: 'number', group: 'Vitals' },
  { path: 'data.vitalRBS', label: 'RBS', type: 'number', group: 'Vitals' },
  { path: 'data.vitalTemp', label: 'Temperature', type: 'number', group: 'Vitals' },
  { path: 'data.vitalSpo2', label: 'SpO2', type: 'number', group: 'Vitals' },
  { path: 'data.weight', label: 'Weight', type: 'number', group: 'Vitals' },
  { path: 'data.height', label: 'Height', type: 'number', group: 'Vitals' },
  { path: 'data.bmi', label: 'BMI', type: 'number', group: 'Vitals' },

  { path: 'data.cyanosisPeripheral', label: 'Cyanosis (Peripheral)', type: 'boolean', group: 'General Exam' },
  { path: 'data.cyanosisCentral', label: 'Cyanosis (Central)', type: 'boolean', group: 'General Exam' },
  { path: 'data.jaundice', label: 'Jaundice', type: 'boolean', group: 'General Exam' },
  { path: 'data.pallor', label: 'Pallor', type: 'boolean', group: 'General Exam' },

  ...REFERRAL_FIELDS,
];

const PEDIATRIC_FIELDS: FieldDescriptor[] = [
  { path: '_id', label: 'ID', type: 'string', group: 'Identity' },
  { path: 'patientCode', label: 'Patient Code', type: 'string', group: 'Identity' },
  { path: 'patientName', label: 'Patient Name', type: 'string', group: 'Identity' },
  { path: 'createdAt', label: 'Created At', type: 'date', group: 'Identity' },

  { path: 'data.houseNumber', label: 'House Number', type: 'string', group: 'Demographics' },
  { path: 'data.code', label: 'Code', type: 'string', group: 'Demographics' },
  { path: 'data.pov', label: 'POV', type: 'boolean', group: 'Demographics' },
  { path: 'data.sex', label: 'Sex', type: 'string', group: 'Demographics', enum: ['M', 'F'] },
  { path: 'data.age', label: 'Age', type: 'number', group: 'Demographics' },
  { path: 'data.mobileNumber', label: 'Mobile Number', type: 'string', group: 'Demographics' },
  { path: 'data.complaints', label: 'Complaints', type: 'array', group: 'Complaints' },
  { path: 'data.weight', label: 'Weight', type: 'number', group: 'Vitals' },
  { path: 'data.height', label: 'Height', type: 'number', group: 'Vitals' },
  { path: 'data.vitalHR', label: 'Heart Rate', type: 'number', group: 'Vitals' },
  { path: 'data.vitalTemp', label: 'Temperature', type: 'number', group: 'Vitals' },
  { path: 'data.vitalSpo2', label: 'SpO2', type: 'number', group: 'Vitals' },
  ...REFERRAL_FIELDS,
];

const CLINIC_TYPES = [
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
  'family-medicine',
];

const CLINIC_VISIT_FIELDS: FieldDescriptor[] = [
  { path: '_id', label: 'ID', type: 'string', group: 'Identity' },
  { path: 'patientId', label: 'Patient ID', type: 'string', group: 'Identity' },
  { path: 'patientCode', label: 'Patient Code', type: 'string', group: 'Identity' },
  { path: 'clinicType', label: 'Clinic Type', type: 'string', group: 'Visit', enum: CLINIC_TYPES },
  { path: 'status', label: 'Status', type: 'string', group: 'Visit', enum: ['completed', 'follow-up', 'referred', 'check-again'] },
  { path: 'createdAt', label: 'Created At', type: 'date', group: 'Visit' },

  { path: 'data.visitDate', label: 'Visit Date', type: 'date', group: 'Visit' },
  { path: 'data.doctorName', label: 'Doctor Name', type: 'string', group: 'Visit' },
  { path: 'data.diagnosis', label: 'Diagnosis (list)', type: 'array', group: 'Clinical' },
  { path: 'data.treatment', label: 'Treatment (list)', type: 'array', group: 'Clinical' },
  { path: 'data.medications', label: 'Medications (list)', type: 'array', group: 'Clinical' },
  { path: 'data.notes', label: 'Notes', type: 'string', group: 'Clinical' },
  { path: 'data.followUpDate', label: 'Follow Up Date', type: 'date', group: 'Clinical' },

  { path: 'data.vitals.BP', label: 'Vitals: BP', type: 'string', group: 'Vitals' },
  { path: 'data.vitals.HR', label: 'Vitals: HR', type: 'number', group: 'Vitals' },
  { path: 'data.vitals.temperature', label: 'Vitals: Temperature', type: 'number', group: 'Vitals' },
  { path: 'data.vitals.weight', label: 'Vitals: Weight', type: 'number', group: 'Vitals' },
  { path: 'data.vitals.height', label: 'Vitals: Height', type: 'number', group: 'Vitals' },
];

const LAB_TYPES = ['blood', 'urine', 'stool', 'cr_urea', 'labs'];
const LAB_STATUSES = ['pending', 'completed', 'in', 'out', 'required'];

const LAB_TEST_FIELDS: FieldDescriptor[] = [
  { path: '_id', label: 'ID', type: 'string', group: 'Identity' },
  { path: 'patientId', label: 'Patient ID', type: 'string', group: 'Identity' },
  { path: 'patientCode', label: 'Patient Code', type: 'string', group: 'Identity' },
  { path: 'testType', label: 'Test Type', type: 'string', group: 'Test', enum: LAB_TYPES },
  { path: 'status', label: 'Status', type: 'string', group: 'Test', enum: LAB_STATUSES },
  { path: 'createdAt', label: 'Created At', type: 'date', group: 'Test' },

  { path: 'data.testDate', label: 'Test Date', type: 'date', group: 'Test' },
  { path: 'data.technician', label: 'Technician', type: 'string', group: 'Test' },
  { path: 'data.notes', label: 'Notes', type: 'string', group: 'Test' },
  { path: 'data.inTimestamp', label: 'IN Timestamp', type: 'date', group: 'Test' },
  { path: 'data.outTimestamp', label: 'OUT Timestamp', type: 'date', group: 'Test' },

  { path: 'data.CBC.WBCs', label: 'CBC: WBCs', type: 'number', group: 'CBC' },
  { path: 'data.CBC.RBCs', label: 'CBC: RBCs', type: 'number', group: 'CBC' },
  { path: 'data.CBC.Hemoglobin', label: 'CBC: Hemoglobin', type: 'number', group: 'CBC' },
  { path: 'data.CBC.Hematocrit', label: 'CBC: Hematocrit', type: 'number', group: 'CBC' },
  { path: 'data.CBC.Platelets', label: 'CBC: Platelets', type: 'number', group: 'CBC' },

  { path: 'data.LFT.ALT (GLT)', label: 'LFT: ALT', type: 'number', group: 'LFT' },
  { path: 'data.LFT.AST (GOT)', label: 'LFT: AST', type: 'number', group: 'LFT' },
  { path: 'data.LFT.Albumin', label: 'LFT: Albumin', type: 'number', group: 'LFT' },
  { path: 'data.LFT.Total Bilirubin', label: 'LFT: Total Bilirubin', type: 'number', group: 'LFT' },

  { path: 'data.RFT.Creatinine', label: 'RFT: Creatinine', type: 'number', group: 'RFT' },
  { path: 'data.RFT.Urea', label: 'RFT: Urea', type: 'number', group: 'RFT' },
  { path: 'data.RFT.Uric Acid', label: 'RFT: Uric Acid', type: 'number', group: 'RFT' },

  { path: 'data.lipidProfile.Cholesterol', label: 'Lipid: Cholesterol', type: 'number', group: 'Lipid Profile' },
  { path: 'data.lipidProfile.Triglycerides', label: 'Lipid: Triglycerides', type: 'number', group: 'Lipid Profile' },
  { path: 'data.lipidProfile.HDL', label: 'Lipid: HDL', type: 'number', group: 'Lipid Profile' },
  { path: 'data.lipidProfile.LDL', label: 'Lipid: LDL', type: 'number', group: 'Lipid Profile' },

  { path: 'data.otherTests.Random Glucose', label: 'Random Glucose', type: 'number', group: 'Other' },
  { path: 'data.otherTests.HbA1C', label: 'HbA1C', type: 'number', group: 'Other' },
  { path: 'data.otherTests.HBV', label: 'HBV', type: 'auto', group: 'Other' },
  { path: 'data.otherTests.HCV', label: 'HCV', type: 'auto', group: 'Other' },

  { path: 'data.crUrea.creatinine', label: 'CrUrea: Creatinine', type: 'number', group: 'Cr / Urea' },
  { path: 'data.crUrea.urea', label: 'CrUrea: Urea', type: 'number', group: 'Cr / Urea' },
  { path: 'data.crUrea.albumin', label: 'CrUrea: Albumin', type: 'number', group: 'Cr / Urea' },
];

const DISPENSING_FIELDS: FieldDescriptor[] = [
  { path: '_id', label: 'ID', type: 'string', group: 'Identity' },
  { path: 'patientId', label: 'Patient ID', type: 'string', group: 'Identity' },
  { path: 'medicineId', label: 'Medicine ID', type: 'string', group: 'Identity' },
  { path: 'createdAt', label: 'Created At', type: 'date', group: 'Identity' },

  { path: 'data.patientCode', label: 'Patient Code', type: 'string', group: 'Patient' },
  { path: 'data.patientName', label: 'Patient Name', type: 'string', group: 'Patient' },
  { path: 'data.medicineName', label: 'Medicine Name', type: 'string', group: 'Medicine' },
  { path: 'data.kindName', label: 'Kind Name', type: 'string', group: 'Medicine' },
  { path: 'data.kindId', label: 'Kind ID', type: 'string', group: 'Medicine' },
  { path: 'data.quantity', label: 'Quantity', type: 'number', group: 'Dispensing' },
  { path: 'data.remainingQuantity', label: 'Remaining Quantity', type: 'number', group: 'Dispensing' },
  { path: 'data.dosage', label: 'Dosage', type: 'string', group: 'Dispensing' },
  { path: 'data.instructions', label: 'Instructions', type: 'string', group: 'Dispensing' },
  { path: 'data.dispensedBy', label: 'Dispensed By', type: 'string', group: 'Dispensing' },
  { path: 'data.dispensedAt', label: 'Dispensed At', type: 'date', group: 'Dispensing' },
  { path: 'data.notes', label: 'Notes', type: 'string', group: 'Dispensing' },
];

const MEDICINE_FIELDS: FieldDescriptor[] = [
  { path: '_id', label: 'ID', type: 'string' },
  { path: 'barcode', label: 'Barcode', type: 'string' },
  { path: 'name', label: 'Name', type: 'string' },
  { path: 'createdAt', label: 'Created At', type: 'date' },
  { path: 'updatedAt', label: 'Updated At', type: 'date' },
];

const KIND_FIELDS: FieldDescriptor[] = [
  { path: '_id', label: 'ID', type: 'string' },
  { path: 'medicineId', label: 'Medicine ID', type: 'string' },
  { path: 'kindName', label: 'Kind Name', type: 'string' },
  { path: 'medicineType', label: 'Medicine Type', type: 'string', enum: ['Pills', 'Effervescent', 'Syrup'] },
  { path: 'expirationDate', label: 'Expiration Date', type: 'date' },
  { path: 'freeSample', label: 'Free Sample', type: 'boolean' },
  { path: 'warningThreshold', label: 'Warning Threshold', type: 'number' },
  { path: 'quantity', label: 'Quantity', type: 'number' },
  { path: 'pillsPerStrip', label: 'Pills/Strip', type: 'number' },
  { path: 'stripsPerBox', label: 'Strips/Box', type: 'number' },
  { path: 'sachetsPerBox', label: 'Sachets/Box', type: 'number' },
  { path: 'createdAt', label: 'Created At', type: 'date' },
];

const STOCK_MOVEMENT_FIELDS: FieldDescriptor[] = [
  { path: '_id', label: 'ID', type: 'string' },
  { path: 'kindId', label: 'Kind ID', type: 'string' },
  { path: 'medicineId', label: 'Medicine ID', type: 'string' },
  { path: 'direction', label: 'Direction', type: 'string', enum: ['IN', 'OUT', 'ADJUSTMENT'] },
  { path: 'quantity', label: 'Quantity', type: 'number' },
  { path: 'reason', label: 'Reason', type: 'string' },
  { path: 'referenceType', label: 'Reference Type', type: 'string' },
  { path: 'referenceId', label: 'Reference ID', type: 'string' },
  { path: 'createdBy', label: 'Created By', type: 'string' },
  { path: 'createdAt', label: 'Created At', type: 'date' },
];

const AUDIT_LOG_FIELDS: FieldDescriptor[] = [
  { path: 'id', label: 'ID', type: 'string' },
  { path: 'at', label: 'When', type: 'date' },
  { path: 'domain', label: 'Domain', type: 'string', enum: ['patients', 'labs', 'pharmacy', 'clinics'] },
  { path: 'action', label: 'Action', type: 'string', enum: ['create', 'update', 'delete'] },
  { path: 'entity', label: 'Entity', type: 'string' },
  { path: 'entityId', label: 'Entity ID', type: 'string' },
  { path: 'actorEmail', label: 'Actor Email', type: 'string' },
  { path: 'actorDisplayName', label: 'Actor Name', type: 'string' },
  { path: 'message', label: 'Message', type: 'string' },
];

const FORM_TELEMETRY_FIELDS: FieldDescriptor[] = [
  { path: 'id', label: 'ID', type: 'string' },
  { path: 'sessionId', label: 'Session ID', type: 'string' },
  { path: 'formId', label: 'Form ID', type: 'string' },
  { path: 'formLabel', label: 'Form Label', type: 'string' },
  { path: 'userEmail', label: 'User Email', type: 'string' },
  { path: 'userDisplayName', label: 'User Name', type: 'string' },
  { path: 'openedAt', label: 'Opened At', type: 'date' },
  { path: 'closedAt', label: 'Closed At', type: 'date' },
  { path: 'durationMs', label: 'Duration (ms)', type: 'number' },
  { path: 'outcome', label: 'Outcome', type: 'string', enum: ['submitted', 'cancelled', 'abandoned', 'open'] },
];

const USER_FIELDS: FieldDescriptor[] = [
  { path: '_id', label: 'ID', type: 'string' },
  { path: 'email', label: 'Email', type: 'string' },
  { path: 'displayName', label: 'Display Name', type: 'string' },
  { path: 'isAdmin', label: 'Admin', type: 'boolean' },
  { path: 'isGuest', label: 'Guest', type: 'boolean' },
  { path: 'lastLoginAt', label: 'Last Login', type: 'date' },
  { path: 'lastOnlineAt', label: 'Last Online', type: 'date' },
  { path: 'createdAt', label: 'Created At', type: 'date' },
  { path: 'updatedAt', label: 'Updated At', type: 'date' },
];

export const ENTITY_DESCRIPTORS: Record<EntityKey, EntityDescriptor> = {
  adult_patients: {
    key: 'adult_patients',
    label: 'Adult Patients',
    defaultDateField: 'data.createdAt',
    fields: ADULT_FIELDS,
    relationships: [
      { key: 'visits', label: 'Clinic Visits', to: 'clinic_visits', from: '_id', toField: 'patientId', alsoMatchPatientCode: true },
      { key: 'labs', label: 'Lab Tests', to: 'lab_tests', from: '_id', toField: 'patientId', alsoMatchPatientCode: true },
      { key: 'dispensing', label: 'Dispensing', to: 'dispensing', from: '_id', toField: 'patientId', alsoMatchPatientCode: true },
    ],
  },
  pediatric_patients: {
    key: 'pediatric_patients',
    label: 'Pediatric Patients',
    defaultDateField: 'data.createdAt',
    fields: PEDIATRIC_FIELDS,
    relationships: [
      { key: 'visits', label: 'Clinic Visits', to: 'clinic_visits', from: '_id', toField: 'patientId', alsoMatchPatientCode: true },
      { key: 'labs', label: 'Lab Tests', to: 'lab_tests', from: '_id', toField: 'patientId', alsoMatchPatientCode: true },
      { key: 'dispensing', label: 'Dispensing', to: 'dispensing', from: '_id', toField: 'patientId', alsoMatchPatientCode: true },
    ],
  },
  clinic_visits: {
    key: 'clinic_visits',
    label: 'Clinic Visits',
    defaultDateField: 'data.visitDate',
    fields: CLINIC_VISIT_FIELDS,
    relationships: [
      { key: 'adult', label: 'Adult Patient', to: 'adult_patients', from: 'patientId', toField: '_id', alsoMatchPatientCode: true },
      { key: 'pediatric', label: 'Pediatric Patient', to: 'pediatric_patients', from: 'patientId', toField: '_id', alsoMatchPatientCode: true },
    ],
  },
  lab_tests: {
    key: 'lab_tests',
    label: 'Lab Tests',
    defaultDateField: 'data.testDate',
    fields: LAB_TEST_FIELDS,
    relationships: [
      { key: 'adult', label: 'Adult Patient', to: 'adult_patients', from: 'patientId', toField: '_id', alsoMatchPatientCode: true },
      { key: 'pediatric', label: 'Pediatric Patient', to: 'pediatric_patients', from: 'patientId', toField: '_id', alsoMatchPatientCode: true },
    ],
  },
  dispensing: {
    key: 'dispensing',
    label: 'Dispensing',
    defaultDateField: 'data.dispensedAt',
    fields: DISPENSING_FIELDS,
    relationships: [
      { key: 'adult', label: 'Adult Patient', to: 'adult_patients', from: 'patientId', toField: '_id', alsoMatchPatientCode: true },
      { key: 'pediatric', label: 'Pediatric Patient', to: 'pediatric_patients', from: 'patientId', toField: '_id', alsoMatchPatientCode: true },
      { key: 'medicine', label: 'Medicine', to: 'medicines', from: 'medicineId', toField: '_id' },
      { key: 'kind', label: 'Kind', to: 'kinds', from: 'data.kindId', toField: '_id' },
    ],
  },
  medicines: {
    key: 'medicines',
    label: 'Medicines',
    defaultDateField: 'createdAt',
    fields: MEDICINE_FIELDS,
    relationships: [
      { key: 'kinds', label: 'Kinds', to: 'kinds', from: '_id', toField: 'medicineId' },
      { key: 'dispensing', label: 'Dispensing', to: 'dispensing', from: '_id', toField: 'medicineId' },
      { key: 'stock', label: 'Stock Movements', to: 'stock_movements', from: '_id', toField: 'medicineId' },
    ],
  },
  kinds: {
    key: 'kinds',
    label: 'Medicine Kinds',
    defaultDateField: 'createdAt',
    fields: KIND_FIELDS,
    relationships: [
      { key: 'medicine', label: 'Medicine', to: 'medicines', from: 'medicineId', toField: '_id' },
      { key: 'stock', label: 'Stock Movements', to: 'stock_movements', from: '_id', toField: 'kindId' },
    ],
  },
  stock_movements: {
    key: 'stock_movements',
    label: 'Stock Movements',
    defaultDateField: 'createdAt',
    fields: STOCK_MOVEMENT_FIELDS,
    relationships: [
      { key: 'medicine', label: 'Medicine', to: 'medicines', from: 'medicineId', toField: '_id' },
      { key: 'kind', label: 'Kind', to: 'kinds', from: 'kindId', toField: '_id' },
    ],
  },
  audit_logs: {
    key: 'audit_logs',
    label: 'Audit Logs',
    defaultDateField: 'at',
    fields: AUDIT_LOG_FIELDS,
    relationships: [],
  },
  form_telemetry: {
    key: 'form_telemetry',
    label: 'Form Telemetry',
    defaultDateField: 'openedAt',
    fields: FORM_TELEMETRY_FIELDS,
    relationships: [],
  },
  users: {
    key: 'users',
    label: 'Users',
    defaultDateField: 'createdAt',
    fields: USER_FIELDS,
    relationships: [],
  },
};

const MODEL_BY_ENTITY = {
  adult_patients: AdultPatient,
  pediatric_patients: PediatricPatient,
  clinic_visits: ClinicVisit,
  lab_tests: LabTest,
  dispensing: Dispensing,
  medicines: Medicine,
  kinds: Kind,
  stock_movements: StockMovement,
  audit_logs: AuditLog,
  form_telemetry: FormTelemetry,
  users: User,
} as const;

export function getModelForEntity(entity: EntityKey) {
  return MODEL_BY_ENTITY[entity];
}

const SAMPLE_PATH_LIMIT = 250;

/**
 * Walk JSONB row data and discover dotted paths so the UI can offer "free-form"
 * suggestions beyond the curated catalog. Skips array indices to keep the
 * suggestions stable (we still allow users to type explicit indices).
 */
function collectPaths(value: unknown, prefix: string, out: Set<string>, depth: number) {
  if (depth > 5) return;
  if (out.size > 600) return;
  if (value === null || value === undefined) return;
  if (typeof value !== 'object') return;
  if (Array.isArray(value)) return;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    out.add(path);
    if (child && typeof child === 'object' && !Array.isArray(child)) {
      collectPaths(child, path, out, depth + 1);
    }
  }
}

/**
 * Augment the curated descriptors with dynamically discovered JSONB paths so
 * the user can pick fields that we did not catalog explicitly (e.g. site-specific
 * complaints, custom analyses, …).
 */
export async function buildSchemaCatalog(): Promise<{
  entities: Array<EntityDescriptor & { discoveredPaths: string[] }>;
}> {
  const out: Array<EntityDescriptor & { discoveredPaths: string[] }> = [];
  for (const descriptor of Object.values(ENTITY_DESCRIPTORS)) {
    const Model = MODEL_BY_ENTITY[descriptor.key];
    let discovered = new Set<string>();
    try {
      const sample = await (Model as any).findAll({
        order: [['createdAt', 'DESC']],
        limit: SAMPLE_PATH_LIMIT,
      });
      for (const row of sample) {
        const plain = (row as any).get ? (row as any).get({ plain: true }) : row;
        const data = plain?.data;
        if (data && typeof data === 'object') {
          collectPaths(data, 'data', discovered, 0);
        }
      }
    } catch {
      // Some models do not have createdAt — silently fall back to no discovery.
      try {
        const sample = await (Model as any).findAll({ limit: SAMPLE_PATH_LIMIT });
        for (const row of sample) {
          const plain = (row as any).get ? (row as any).get({ plain: true }) : row;
          const data = plain?.data;
          if (data && typeof data === 'object') {
            collectPaths(data, 'data', discovered, 0);
          }
        }
      } catch {
        discovered = new Set<string>();
      }
    }
    const known = new Set(descriptor.fields.map((f) => f.path));
    const discoveredOnly = Array.from(discovered).filter((p) => !known.has(p)).sort();
    out.push({ ...descriptor, discoveredPaths: discoveredOnly });
  }
  return { entities: out };
}
