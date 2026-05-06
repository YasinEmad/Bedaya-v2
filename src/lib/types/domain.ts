export type ClinicType =
  | "internal-medicine"
  | "orthopedics"
  | "ophthalmology"
  | "obstetrics-gynecology"
  | "dermatology"
  | "dental"
  | "cardiology"
  | "surgery"
  | "ent"
  | "pediatrics-clinic";

export type ApiPagination = {
  total: number;
  page: number;
  limit: number;
  pages: number;
};

export type AuthUser = {
  _id: string;
  email: string;
  displayName: string;
  clinicRoles: string[];
  isAdmin: boolean;
  isGuest?: boolean;
  isOnline?: boolean;
  lastLoginAt?: string | null;
  lastOnlineAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdultPatient = {
  _id: string;
  houseNumber: string;
  patientCode: string;
  pov: boolean;
  patientName: string;
  sex: "male" | "female";
  age: number;
  referrals?: Record<string, boolean>;
  [key: string]: unknown;
};

export type PediatricPatient = {
  _id: string;
  houseNumber: string;
  patientCode: string;
  pov: boolean;
  patientName: string;
  sex: "male" | "female";
  age: number;
  referrals?: Record<string, boolean>;
  [key: string]: unknown;
};

export type ClinicVisit = {
  _id: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  clinicType: ClinicType;
  visitDate: string;
  diagnosis: string[];
  treatment: string[];
  medications: Array<{
    medicineId: string;
    medicineName: string;
    dosage: string;
    quantity: number;
    instructions: string;
  }>;
  followUpDate?: string;
  notes?: string;
  doctorName: string;
  /** `check-again`: patient stepped out (e.g. labs) and should return — same visit row, visible for security */
  status: "completed" | "follow-up" | "referred" | "check-again";
  vitals?: {
    BP?: string;
    HR?: number;
    temperature?: number;
    weight?: number;
    height?: number;
  };
  createdAt: string;
  updatedAt: string;
};

/** Payload for POST /clinics/visit */
export type CreateClinicVisitData = {
  patientId: string;
  patientName: string;
  patientCode?: string;
  clinicType: ClinicType;
  diagnosis: string[];
  treatment: string[];
  medications?: ClinicVisit["medications"];
  followUpDate?: string;
  notes?: string;
  doctorName: string;
  status: ClinicVisit["status"];
  vitals?: ClinicVisit["vitals"];
  visitDate?: string;
};

export type ClinicStatistics = {
  totalVisits: number;
  visitsByClinic: Record<string, number>;
  monthlyVisits: Array<{ month: string; count: number }>;
  averageWaitTime: number;
  averageWaitByClinic?: Record<string, number>;
  completionRate: number;
  topDiagnoses: Array<{ diagnosis: string; count: number }>;
};

export type LabTest = {
  _id: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  testDate: string;
  testType: "labs" | "blood" | "urine" | "stool" | "cr_urea";
  status: "pending" | "completed" | "in" | "out" | "required";
  CBC?: Record<string, number | undefined>;
  urineAnalysis?: Record<string, string | number | boolean | undefined>;
  stoolAnalysis?: Record<string, string | boolean | undefined>;
  crUrea?: { creatinine?: number; urea?: number; eGFR?: number };
  LFT?: Record<string, number | undefined>;
  RFT?: Record<string, number | undefined>;
  lipidProfile?: Record<string, number | undefined>;
  otherTests?: Record<string, number | undefined>;
  notes?: string;
  technician?: string;
  inTimestamp?: string;
  outTimestamp?: string;
  createdAt: string;
  updatedAt: string;
};

/** Payload for POST /labs/tests and partial PUT /labs/test/:id */
export type CreateLabTestData = {
  patientId: string;
  patientName: string;
  patientCode?: string;
  testType: LabTest["testType"];
  status?: LabTest["status"];
  CBC?: LabTest["CBC"];
  urineAnalysis?: LabTest["urineAnalysis"];
  stoolAnalysis?: LabTest["stoolAnalysis"];
  crUrea?: LabTest["crUrea"];
  LFT?: LabTest["LFT"];
  RFT?: LabTest["RFT"];
  lipidProfile?: LabTest["lipidProfile"];
  otherTests?: LabTest["otherTests"];
  notes?: string;
  inTimestamp?: string;
  outTimestamp?: string;
};

export type LabStatistics = {
  totalTests: number;
  pendingTests: number;
  completedTests: number;
  testsByType: {
    blood: number;
    urine: number;
    stool: number;
    cr_urea: number;
  };
  recentActivity: Array<{ date: string; count: number }>;
};

export type MedicineType = "Pills" | "Effervescent" | "Syrup";

export type Kind = {
  _id: string;
  medicineId: string;
  kindName: string;
  medicineType: MedicineType;
  expirationDate?: string;
  freeSample: boolean;
  warningThreshold?: number;
  /** Stock in base units: pills (Pills), sachets (Effervescent), bottles (Syrup). */
  quantity: number;
  pillsPerStrip?: number;
  stripsPerBox?: number;
  sachetsPerBox?: number;
  createdAt: string;
  updatedAt: string;
};

export type Medicine = {
  _id: string;
  barcode: string;
  name: string;
  kinds?: Kind[];
  createdAt: string;
  updatedAt: string;
};

export type DispensingRemainingPart = {
  dispenseTier: string;
  tierAmount: number;
};

export type DispensingRecord = {
  _id: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  medicineId: string;
  medicineName: string;
  kindId: string;
  kindName: string;
  /** Dispensed amount in the same base units as `Kind.quantity` for this kind. */
  quantity: number;
  /** Pending amount for later fulfillment — informational only; never deducted from stock. */
  remainingQuantity?: number;
  remainingQuantityParts?: DispensingRemainingPart[];
  dosage: string;
  instructions: string;
  dispensedBy: string;
  dispensedAt: string;
  notes?: string;
};

export type PharmacyStatistics = {
  totalMedicines: number;
  totalKinds: number;
  lowStockKinds: number;
  totalDispensing: number;
  monthlyDispensing: Array<{ month: string; count: number }>;
  topMedicines: Array<{ medicineName: string; dispensedCount: number }>;
};

export type ReportLabSectionKey = "blood" | "stool" | "urine" | "albuminCreat";
export type ReportClinicSectionKey =
  | "internal-medicine"
  | "orthopedics"
  | "ophthalmology"
  | "obstetrics-gynecology"
  | "dermatology"
  | "dental"
  | "cardiology"
  | "surgery"
  | "ent"
  | "pediatrics-clinic"
  | "family-medicine";

export type ReportConfig = {
  convoyStartDate: string | null;
};

export type ReportSummary = {
  range: { from: string | null; to: string | null };
  checkupReport: {
    checks: { adults: number; pediatrics: number };
    screening: { adults: number; pediatrics: number };
    followUps: { adults: number; pediatrics: number };
    labs: { in: number; out: number };
  };
  labsReport: {
    sections: Record<
      ReportLabSectionKey,
      {
        title: string;
        counts: { adults: number; pediatrics: number; in: number; out: number };
        analysisCounts: Array<{ analysis: string; count: number }>;
      }
    >;
  };
  clinicsReport: {
    sections: Record<
      ReportClinicSectionKey,
      {
        title: string;
        adults: number;
        pediatrics: number;
        referrals: number;
        names: Array<{ name: string; adults: number; pediatrics: number }>;
      }
    >;
  };
  pharmacyReport: {
    treatments: {
      totalPatients: number;
      pillsGiven: number;
      rows: Array<{ name: string; boxes: number; strips: number; pills: number; required: number }>;
    };
  };
};

export type CreateKindData = {
  kindName: string;
  medicineType: MedicineType;
  expirationDate: string;
  freeSample?: boolean;
  warningThreshold?: number;
  quantity?: number;
  pillsPerStrip?: number;
  stripsPerBox?: number;
  sachetsPerBox?: number;
};

export type CreateMedicineData = {
  barcode: string;
  name: string;
  kinds: CreateKindData[];
};

/* ----------------------------- Export builder ----------------------------- */

export type ExportEntityKey =
  | "adult_patients"
  | "pediatric_patients"
  | "clinic_visits"
  | "lab_tests"
  | "dispensing"
  | "medicines"
  | "kinds"
  | "stock_movements"
  | "audit_logs"
  | "form_telemetry"
  | "users";

export type ExportFieldType = "string" | "number" | "boolean" | "date" | "array" | "auto";

export type ExportFieldDescriptor = {
  path: string;
  label: string;
  type: ExportFieldType;
  group?: string;
  enum?: string[];
};

export type ExportRelationshipDescriptor = {
  key: string;
  label: string;
  to: ExportEntityKey;
  from: string;
  toField: string;
  alsoMatchPatientCode?: boolean;
};

export type ExportEntityDescriptor = {
  key: ExportEntityKey;
  label: string;
  defaultDateField: string;
  fields: ExportFieldDescriptor[];
  relationships: ExportRelationshipDescriptor[];
  /** Paths discovered dynamically by sampling JSONB rows. */
  discoveredPaths: string[];
};

export type ExportSchemaCatalog = {
  entities: ExportEntityDescriptor[];
};

export type ExportFilterOp =
  | "equals"
  | "notEquals"
  | "contains"
  | "notContains"
  | "startsWith"
  | "endsWith"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "between"
  | "in"
  | "notIn"
  | "isEmpty"
  | "isNotEmpty"
  | "isTrue"
  | "isFalse"
  | "dateOn"
  | "dateBefore"
  | "dateAfter"
  | "dateBetween";

export type ExportFilterRule = {
  kind: "rule";
  /** "primary" or a join key registered on the primary entity. */
  source: string;
  path: string;
  op: ExportFilterOp;
  value?: unknown;
  values?: unknown[];
};

export type ExportFilterGroup = {
  kind: "group";
  logic: "AND" | "OR";
  rules: Array<ExportFilterRule | ExportFilterGroup>;
};

export type ExportColumn = {
  source: string;
  path: string;
  label: string;
};

export type ExportSort = {
  source: string;
  path: string;
  direction: "asc" | "desc";
};

export type ExportRange =
  | { mode: "all" }
  | { mode: "today" }
  | { mode: "custom"; from?: string | null; to?: string | null }
  | { mode: "convoyDay"; day: number }
  | { mode: "convoyDays"; days: number[] };

export type ExportDefinition = {
  primaryEntity: ExportEntityKey;
  joins?: Array<{ relationship: string; alias?: string }>;
  columns?: ExportColumn[];
  filters?: ExportFilterGroup;
  range?: ExportRange;
  rangeField?: string;
  sort?: ExportSort[];
  limit?: number;
};

export type ExportPreset = {
  id: string;
  name: string;
  description: string | null;
  definition: ExportDefinition;
  createdBy: string | null;
  createdByName: string | null;
  updatedBy: string | null;
  updatedByName: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ExportPreviewResult = {
  columns: ExportColumn[];
  rows: Array<Record<string, unknown>>;
  total: number;
  rangeApplied: Array<{ from: string; to: string }> | null;
  rangeField: string;
};
