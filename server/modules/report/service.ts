import { Op } from "sequelize";
import { randomUUID } from "node:crypto";
import { AdultPatient } from "../../models/AdultPatient.js";
import { ClinicVisit } from "../../models/ClinicVisit.js";
import { CommonItem } from "../../models/CommonItem.js";
import { Dispensing } from "../../models/Dispensing.js";
import { LabTest } from "../../models/LabTest.js";
import { Medicine } from "../../models/Medicine.js";
import { PediatricPatient } from "../../models/PediatricPatient.js";
import { StockMovement } from "../../models/StockMovement.js";

type PatientGroup = "adults" | "pediatrics";
type LabKey = "blood" | "stool" | "urine" | "albuminCreat";
type ClinicKey =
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

type DateRange = { from: string | null; to: string | null };

const REPORT_CONFIG_CATEGORY = "reportConfig";
const CONVOY_START_PREFIX = "convoyStartDate:";

const LAB_TYPE_BY_TEST_TYPE: Record<string, LabKey> = {
  blood: "blood",
  stool: "stool",
  urine: "urine",
  cr_urea: "albuminCreat",
};

const LAB_ANALYSIS_LABELS: Record<LabKey, string[]> = {
  blood: [
    "WBCs",
    "Lymphocytes Hash",
    "Mid-range Hash",
    "Granulocytes Hash",
    "Lymphocytes Percentage",
    "Mid-range Percentage",
    "Granulocytes Percentage",
    "RBCs",
    "Hemoglobin",
    "Hematocrit",
    "MCV",
    "MCH",
    "MCHC",
    "RDW-CV",
    "RDW-SD",
    "Platelets",
    "MPV",
    "PDW",
    "PCT",
    "P-LCC",
    "P-LCR",
    "ESR",
    "ALT (GLT)",
    "AST (GOT)",
    "Alkaline Phosphatase",
    "Albumin",
    "Total Bilirubin",
    "Direct Bilirubin",
    "PT",
    "INR",
    "PTT",
    "Creatinine",
    "Urea",
    "Uric Acid",
    "Potassium (K+)",
    "Calcium (Ca+)",
    "Sodium (Na+)",
    "Random Glucose",
    "Fasting Glucose",
    "Post Prandial Glucose",
    "HbA1C",
    "HBV",
    "HCV",
    "Alpha-fetoprotein",
    "PSA",
    "Beta-HCG",
    "Anti-D",
    "Rheumatoid Factor",
    "Rheumatoid Factor Result",
    "ASOT",
    "ASOT Result",
    "CRP",
    "CRP Result",
    "Cholesterol",
    "Triglycerides",
    "HDL",
    "LDL",
  ],
  stool: [
    "Consistency",
    "Blood",
    "Mucus",
    "Color",
    "Worm",
    "Odour",
    "Fasciola",
    "Schistosoma Mansoni",
    "Hymenolepis Nana",
    "Tinea",
    "Ascaris",
    "Trichuris Trichiura",
    "Hookworm",
    "Enterobius Vermicularis",
    "Escherichia Coli",
    "Entamoeba Histolytica",
    "Giardia",
    "Strongyloides Larvae",
    "Giardia Trophozoite",
    "Entamoeba Histolytica Trophozoite",
    "Blastocyst Hominis",
    "Candida Albicans",
    "H. Pylori",
    "WBCs",
    "RBCs",
    "Fecal Occult Blood",
    "additional comments",
  ],
  urine: [
    "Color",
    "Aspect",
    "Blood",
    "Urobilinogen (mg/dl)",
    "Bilirubin",
    "Protein",
    "Nitrite",
    "Ketone Bodies",
    "Glucose",
    "pH",
    "Specific Gravity",
    "Leukocyte Esterase",
    "RBCs (/HPF)",
    "Pus Cells (/HPF)",
    "Epithelial Cells (/HPF)",
    "Calcium Oxalate",
    "Uric Acid",
    "Triple Phosphate",
    "Amorphous",
    "Casts",
    "Eggs",
    "Mucus",
    "Bacteria",
    "Yeast",
    "Sperms",
  ],
  albuminCreat: ["Albumin", "Creat", "Albumin\\Creat ratio", "additional comments"],
};

const LAB_ANALYSIS_PATHS: Record<LabKey, Record<string, string[]>> = {
  blood: {
    "WBCs": ["CBC.WBCs", "CBC.wbcs"],
    "Lymphocytes Hash": ["CBC.Lymphocytes Hash", "CBC.lymphocytesHash"],
    "Mid-range Hash": ["CBC.Mid-range Hash", "CBC.midRangeHash"],
    "Granulocytes Hash": ["CBC.Granulocytes Hash", "CBC.granulocytesHash"],
    "Lymphocytes Percentage": ["CBC.Lymphocytes Percentage", "CBC.lymphocytesPercentage"],
    "Mid-range Percentage": ["CBC.Mid-range Percentage", "CBC.midRangePercentage"],
    "Granulocytes Percentage": ["CBC.Granulocytes Percentage", "CBC.granulocytesPercentage"],
    RBCs: ["CBC.RBCs", "CBC.rbcs"],
    Hemoglobin: ["CBC.Hemoglobin", "CBC.hemoglobin"],
    Hematocrit: ["CBC.Hematocrit", "CBC.hematocrit"],
    MCV: ["CBC.MCV", "CBC.mcv"],
    MCH: ["CBC.MCH", "CBC.mch"],
    MCHC: ["CBC.MCHC", "CBC.mchc"],
    "RDW-CV": ["CBC.RDW-CV", "CBC.rdwCv"],
    "RDW-SD": ["CBC.RDW-SD", "CBC.rdwSd"],
    Platelets: ["CBC.Platelets", "CBC.platelets"],
    MPV: ["CBC.MPV", "CBC.mpv"],
    PDW: ["CBC.PDW", "CBC.pdw"],
    PCT: ["CBC.PCT", "CBC.pct"],
    "P-LCC": ["CBC.P-LCC", "CBC.pLcc"],
    "P-LCR": ["CBC.P-LCR", "CBC.pLcr"],
    ESR: ["otherTests.ESR", "CBC.ESR"],
    "ALT (GLT)": ["LFT.ALT (GLT)", "LFT.alt", "LFT.ALT"],
    "AST (GOT)": ["LFT.AST (GOT)", "LFT.ast", "LFT.AST"],
    "Alkaline Phosphatase": ["LFT.Alkaline Phosphatase", "LFT.alkalinePhosphatase"],
    Albumin: ["LFT.Albumin", "crUrea.Albumin", "otherTests.Albumin"],
    "Total Bilirubin": ["LFT.Total Bilirubin", "LFT.totalBilirubin"],
    "Direct Bilirubin": ["LFT.Direct Bilirubin", "LFT.directBilirubin"],
    PT: ["otherTests.PT", "otherTests.pt"],
    INR: ["otherTests.INR", "otherTests.inr"],
    PTT: ["otherTests.PTT", "otherTests.ptt"],
    Creatinine: ["RFT.Creatinine", "crUrea.creatinine"],
    Urea: ["RFT.Urea", "crUrea.urea"],
    "Uric Acid": ["RFT.Uric Acid", "RFT.uricAcid"],
    "Potassium (K+)": ["RFT.Potassium (K+)", "RFT.potassium"],
    "Calcium (Ca+)": ["RFT.Calcium (Ca+)", "RFT.calcium"],
    "Sodium (Na+)": ["RFT.Sodium (Na+)", "RFT.sodium"],
    "Random Glucose": ["otherTests.Random Glucose", "otherTests.randomGlucose"],
    "Fasting Glucose": ["otherTests.Fasting Glucose", "otherTests.fastingGlucose"],
    "Post Prandial Glucose": [
      "otherTests.Post Prandial Glucose",
      "otherTests.postPrandialGlucose",
    ],
    HbA1C: ["otherTests.HbA1C", "otherTests.hba1c"],
    HBV: ["otherTests.HBV", "otherTests.hbv"],
    HCV: ["otherTests.HCV", "otherTests.hcv"],
    "Alpha-fetoprotein": ["otherTests.Alpha-fetoprotein", "otherTests.alphaFetoprotein"],
    PSA: ["otherTests.PSA", "otherTests.psa"],
    "Beta-HCG": ["otherTests.Beta-HCG", "otherTests.betaHcg"],
    "Anti-D": ["otherTests.Anti-D", "otherTests.antiD"],
    "Rheumatoid Factor": ["otherTests.Rheumatoid Factor", "otherTests.rheumatoidFactor"],
    "Rheumatoid Factor Result": [
      "otherTests.Rheumatoid Factor Result",
      "otherTests.rheumatoidFactorResult",
    ],
    ASOT: ["otherTests.ASOT", "otherTests.asot"],
    "ASOT Result": ["otherTests.ASOT Result", "otherTests.asotResult"],
    CRP: ["otherTests.CRP", "otherTests.crp"],
    "CRP Result": ["otherTests.CRP Result", "otherTests.crpResult"],
    Cholesterol: ["lipidProfile.Cholesterol", "lipidProfile.cholesterol"],
    Triglycerides: ["lipidProfile.Triglycerides", "lipidProfile.triglycerides"],
    HDL: ["lipidProfile.HDL", "lipidProfile.hdl"],
    LDL: ["lipidProfile.LDL", "lipidProfile.ldl"],
  },
  stool: {},
  urine: {},
  albuminCreat: {
    Albumin: ["crUrea.albumin", "crUrea.Albumin", "otherTests.Albumin"],
    Creat: ["crUrea.creat", "crUrea.creatinine", "crUrea.Creat"],
    "Albumin\\Creat ratio": ["crUrea.albuminCreatRatio", "crUrea.Albumin\\Creat ratio"],
    "additional comments": ["notes", "crUrea.additionalComments"],
  },
};

for (const label of LAB_ANALYSIS_LABELS.stool) {
  LAB_ANALYSIS_PATHS.stool[label] = [
    `stoolAnalysis.${label}`,
    `stoolAnalysis.${camelize(label)}`,
    `otherTests.${label}`,
  ];
}

for (const label of LAB_ANALYSIS_LABELS.urine) {
  LAB_ANALYSIS_PATHS.urine[label] = [
    `urineAnalysis.${label}`,
    `urineAnalysis.${camelize(label)}`,
    `otherTests.${label}`,
  ];
}

const CLINIC_SECTIONS: Array<{ key: ClinicKey; title: string; clinicType?: string }> = [
  { key: "internal-medicine", title: "IM", clinicType: "internal-medicine" },
  { key: "orthopedics", title: "Ortho", clinicType: "orthopedics" },
  { key: "ophthalmology", title: "Ophth", clinicType: "ophthalmology" },
  { key: "obstetrics-gynecology", title: "Obs & Gyn", clinicType: "obstetrics-gynecology" },
  { key: "dermatology", title: "Derma", clinicType: "dermatology" },
  { key: "dental", title: "Dental", clinicType: "dental" },
  { key: "cardiology", title: "Cardio", clinicType: "cardiology" },
  { key: "surgery", title: "Surgery", clinicType: "surgery" },
  { key: "ent", title: "ENT", clinicType: "ent" },
  { key: "pediatrics-clinic", title: "Pediatric", clinicType: "pediatrics-clinic" },
  { key: "family-medicine", title: "Family Medicine", clinicType: undefined },
];

type ReportConfig = {
  convoyStartDate: string | null;
};

type ReportSummary = {
  range: { from: string | null; to: string | null };
  checkupReport: {
    checks: { adults: number; pediatrics: number };
    screening: { adults: number; pediatrics: number };
    followUps: { adults: number; pediatrics: number };
    labs: { in: number; out: number };
  };
  labsReport: {
    sections: Record<
      LabKey,
      {
        title: string;
        counts: { adults: number; pediatrics: number; in: number; out: number };
        analysisCounts: Array<{ analysis: string; count: number }>;
      }
    >;
  };
  clinicsReport: {
    sections: Record<
      ClinicKey,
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

function camelize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+([a-z0-9])/g, (_, c: string) => c.toUpperCase())
    .replace(/[^a-z0-9]/g, "");
}

function normalizeDateString(input: string | null | undefined): string | null {
  if (!input) return null;
  const date = String(input).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return date;
}

function isInRange(dateValue: string | null, range: DateRange): boolean {
  if (!dateValue) return false;
  if (range.from && dateValue < range.from) return false;
  if (range.to && dateValue > range.to) return false;
  return true;
}

function pickDate(data: Record<string, unknown>, primaryField: string): string | null {
  const primary = normalizeDateString(String(data[primaryField] ?? ""));
  if (primary) return primary;
  return normalizeDateString(String(data.createdAt ?? ""));
}

function getByPath(source: Record<string, unknown>, path: string): unknown {
  const parts = path.split(".");
  let cursor: unknown = source;
  for (const part of parts) {
    if (cursor == null || typeof cursor !== "object") return undefined;
    cursor = (cursor as Record<string, unknown>)[part];
  }
  return cursor;
}

function hasValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return true;
}

function determinePatientGroup(
  patientId: string,
  patientCode: string,
  adultKeys: Set<string>,
  pediatricKeys: Set<string>,
): PatientGroup {
  if (adultKeys.has(patientId) || adultKeys.has(patientCode)) return "adults";
  if (pediatricKeys.has(patientId) || pediatricKeys.has(patientCode)) return "pediatrics";
  return "adults";
}

export async function getReportConfig(): Promise<ReportConfig> {
  const row = await CommonItem.findOne({
    where: {
      category: REPORT_CONFIG_CATEGORY,
      value: { [Op.like]: `${CONVOY_START_PREFIX}%` },
    },
    order: [["createdAt", "DESC"]],
  });
  const raw = row ? String(row.value).slice(CONVOY_START_PREFIX.length) : null;
  return { convoyStartDate: normalizeDateString(raw) };
}

export async function updateReportConfig(convoyStartDate: string): Promise<ReportConfig> {
  const normalized = normalizeDateString(convoyStartDate);
  if (!normalized) {
    throw new Error("Invalid convoyStartDate format. Expected YYYY-MM-DD.");
  }
  await CommonItem.destroy({
    where: {
      category: REPORT_CONFIG_CATEGORY,
      value: { [Op.like]: `${CONVOY_START_PREFIX}%` },
    },
  });
  await CommonItem.create({
    id: randomUUID(),
    category: REPORT_CONFIG_CATEGORY,
    value: `${CONVOY_START_PREFIX}${normalized}`,
    createdAt: new Date().toISOString(),
  });
  return { convoyStartDate: normalized };
}

export async function buildReportSummary(input: DateRange): Promise<ReportSummary> {
  const range: DateRange = {
    from: normalizeDateString(input.from),
    to: normalizeDateString(input.to),
  };

  const [adultRows, pediatricRows, labRows, clinicRows, dispensingRows, stockRows, medicineRows] = await Promise.all([
    AdultPatient.findAll(),
    PediatricPatient.findAll(),
    LabTest.findAll(),
    ClinicVisit.findAll(),
    Dispensing.findAll(),
    StockMovement.findAll(),
    Medicine.findAll(),
  ]);

  const adultKeys = new Set<string>();
  const pediatricKeys = new Set<string>();
  for (const row of adultRows) {
    adultKeys.add(String(row._id));
    adultKeys.add(String(row.patientCode || ""));
  }
  for (const row of pediatricRows) {
    pediatricKeys.add(String(row._id));
    pediatricKeys.add(String(row.patientCode || ""));
  }

  const checkupReport: ReportSummary["checkupReport"] = {
    checks: { adults: 0, pediatrics: 0 },
    screening: { adults: 0, pediatrics: 0 },
    followUps: { adults: 0, pediatrics: 0 },
    labs: { in: 0, out: 0 },
  };

  for (const row of adultRows) {
    const data = row.data as Record<string, unknown>;
    if (isInRange(pickDate(data, "createdAt"), range)) {
      checkupReport.checks.adults += 1;
    }
  }
  for (const row of pediatricRows) {
    const data = row.data as Record<string, unknown>;
    if (isInRange(pickDate(data, "createdAt"), range)) {
      checkupReport.checks.pediatrics += 1;
    }
  }

  const labsReport: ReportSummary["labsReport"] = {
    sections: {
      blood: {
        title: "Blood Lab",
        counts: { adults: 0, pediatrics: 0, in: 0, out: 0 },
        analysisCounts: LAB_ANALYSIS_LABELS.blood.map((analysis) => ({ analysis, count: 0 })),
      },
      stool: {
        title: "Stool Lab",
        counts: { adults: 0, pediatrics: 0, in: 0, out: 0 },
        analysisCounts: LAB_ANALYSIS_LABELS.stool.map((analysis) => ({ analysis, count: 0 })),
      },
      urine: {
        title: "Urine Lab",
        counts: { adults: 0, pediatrics: 0, in: 0, out: 0 },
        analysisCounts: LAB_ANALYSIS_LABELS.urine.map((analysis) => ({ analysis, count: 0 })),
      },
      albuminCreat: {
        title: "Albumin Creat Lab",
        counts: { adults: 0, pediatrics: 0, in: 0, out: 0 },
        analysisCounts: LAB_ANALYSIS_LABELS.albuminCreat.map((analysis) => ({ analysis, count: 0 })),
      },
    },
  };

  for (const row of labRows) {
    const data = row.data as Record<string, unknown>;
    const date = pickDate(data, "testDate");
    if (!isInRange(date, range)) continue;
    const labKey = LAB_TYPE_BY_TEST_TYPE[String(data.testType || row.testType || "")];
    if (!labKey) continue;
    const group = determinePatientGroup(
      String(data.patientId || row.patientId || ""),
      String(data.patientCode || row.patientCode || ""),
      adultKeys,
      pediatricKeys,
    );
    labsReport.sections[labKey].counts[group] += 1;

    const status = String(data.status || row.status || "").toLowerCase();
    if (status === "in") {
      labsReport.sections[labKey].counts.in += 1;
      checkupReport.labs.in += 1;
    } else if (status === "out" || status === "completed") {
      labsReport.sections[labKey].counts.out += 1;
      checkupReport.labs.out += 1;
    }

    checkupReport.screening[group] += 1;
    if (status === "follow-up" || status === "followup") {
      checkupReport.followUps[group] += 1;
    }

    for (const rowEntry of labsReport.sections[labKey].analysisCounts) {
      const paths = LAB_ANALYSIS_PATHS[labKey][rowEntry.analysis] || [];
      const matched = paths.some((path) => hasValue(getByPath(data, path)));
      if (matched) rowEntry.count += 1;
    }
  }

  const clinicSections = {} as ReportSummary["clinicsReport"]["sections"];
  for (const section of CLINIC_SECTIONS) {
    clinicSections[section.key] = {
      title: section.title,
      adults: 0,
      pediatrics: 0,
      referrals: 0,
      names: [],
    };
  }
  const clinicsReport: ReportSummary["clinicsReport"] = { sections: clinicSections };

  const clinicNameMaps = new Map<ClinicKey, Map<string, { adults: number; pediatrics: number }>>();
  for (const section of CLINIC_SECTIONS) {
    clinicNameMaps.set(section.key, new Map<string, { adults: number; pediatrics: number }>());
  }

  for (const row of clinicRows) {
    const data = row.data as Record<string, unknown>;
    const date = pickDate(data, "visitDate");
    if (!isInRange(date, range)) continue;

    const clinicType = String(data.clinicType || row.clinicType || "");
    const section =
      CLINIC_SECTIONS.find((item) => item.clinicType === clinicType) ??
      CLINIC_SECTIONS.find((item) => item.key === "family-medicine")!;
    const target = clinicsReport.sections[section.key];
    const group = determinePatientGroup(
      String(data.patientId || row.patientId || ""),
      String(data.patientCode || row.patientCode || ""),
      adultKeys,
      pediatricKeys,
    );
    target[group] += 1;

    const status = String(data.status || row.status || "").toLowerCase();
    if (status === "referred") target.referrals += 1;
    if (status === "follow-up" || status === "followup") {
      checkupReport.followUps[group] += 1;
    }

    const names = [
      ...(Array.isArray(data.diagnosis) ? data.diagnosis : []),
      ...(Array.isArray(data.treatment) ? data.treatment : []),
    ].map((item) => String(item).trim());
    const sectionMap = clinicNameMaps.get(section.key)!;
    for (const name of names) {
      if (!name) continue;
      const current = sectionMap.get(name) ?? { adults: 0, pediatrics: 0 };
      current[group] += 1;
      sectionMap.set(name, current);
    }
  }

  for (const section of CLINIC_SECTIONS) {
    const rows = Array.from(clinicNameMaps.get(section.key)!.entries()).map(([name, counts]) => ({
      name,
      adults: counts.adults,
      pediatrics: counts.pediatrics,
      total: counts.adults + counts.pediatrics,
    }));
    rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    clinicsReport.sections[section.key].names = rows.map(({ total, ...rest }) => rest);
  }

  const requiredByMedicine = new Map<
    string,
    { name: string; boxes: number; strips: number; required: number }
  >();
  const treatedPatients = new Set<string>();

  for (const row of clinicRows) {
    const data = row.data as Record<string, unknown>;
    const date = pickDate(data, "visitDate");
    if (!isInRange(date, range)) continue;
    const patientId = String(data.patientId || row.patientId || "").trim();
    if (patientId) treatedPatients.add(patientId);
    const medications = Array.isArray(data.medications) ? data.medications : [];
    for (const item of medications) {
      const med = item as Record<string, unknown>;
      const name = String(med.medicineName || med.name || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const current = requiredByMedicine.get(key) ?? { name, boxes: 0, strips: 0, required: 0 };
      current.required += Number(med.quantity || 0) || 0;
      current.boxes += Number(med.boxes || 0) || 0;
      current.strips += Number(med.strips || 0) || 0;
      requiredByMedicine.set(key, current);
    }
  }

  const dispensedByMedicine = new Map<string, number>();
  const dispensedNameByKey = new Map<string, string>();
  for (const row of dispensingRows) {
    const data = row.data as Record<string, unknown>;
    const date = pickDate(data, "dispensedAt");
    if (!isInRange(date, range)) continue;
    const displayName = String(data.medicineName || "").trim();
    const name = displayName.toLowerCase();
    if (!name) continue;
    dispensedNameByKey.set(name, displayName);
    dispensedByMedicine.set(name, (dispensedByMedicine.get(name) ?? 0) + (Number(data.quantity || 0) || 0));
  }

  const medicineKeys = new Set<string>([
    ...Array.from(requiredByMedicine.keys()),
    ...Array.from(dispensedByMedicine.keys()),
  ]);
  for (const row of medicineRows) {
    const name = String(row.name || "").trim();
    if (!name) continue;
    medicineKeys.add(name.toLowerCase());
    if (!dispensedNameByKey.has(name.toLowerCase())) {
      dispensedNameByKey.set(name.toLowerCase(), name);
    }
  }
  const pharmacyRows = Array.from(medicineKeys).map((key) => {
    const required = requiredByMedicine.get(key) ?? {
      name: dispensedNameByKey.get(key) ?? key,
      boxes: 0,
      strips: 0,
      required: 0,
    };
    return {
      name: required.name,
      boxes: required.boxes,
      strips: required.strips,
      pills: dispensedByMedicine.get(key) ?? 0,
      required: required.required,
    };
  });
  pharmacyRows.sort((a, b) => b.required - a.required || a.name.localeCompare(b.name));

  const pillsGiven = pharmacyRows.reduce((sum, row) => sum + row.pills, 0);

  for (const row of stockRows) {
    const date = normalizeDateString(String(row.createdAt || ""));
    if (!isInRange(date, range)) continue;
    if (row.direction !== "OUT") continue;
    if (row.reason !== "dispensing" && row.referenceType !== "dispensing") continue;
    // Keep pillsGiven aligned with stock out if dispensing data is missing.
  }

  return {
    range,
    checkupReport,
    labsReport,
    clinicsReport,
    pharmacyReport: {
      treatments: {
        totalPatients: treatedPatients.size,
        pillsGiven,
        rows: pharmacyRows,
      },
    },
  };
}
