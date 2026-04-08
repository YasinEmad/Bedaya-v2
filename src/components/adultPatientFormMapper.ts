import type { AdultPatient } from "../store/slices/patientsSlice";

/** Default empty state — must match AddAdultPatientForm FormData defaults */
export function getDefaultAdultFormData() {
  return {
    houseNumber: "",
    code: "",
    pov: false,
    patientName: "",
    sex: "",
    age: "",
    occupation: "",
    mobileNumber: "",
    maritalStatus: "",
    ifMarriedChildren: "",
    ageOfYoungest: "",
    educationLevel: "",
    smoking: "",
    smokingRate: "",
    smokingType: "",
    smokingOther: "",
    smokingCessation: "",
    smokingIfYes: "",
    smokingDuration: "",
    menstruation: "",
    gravidaNumber: "",
    abortionNumber: "",
    contraception: "",
    contraceptionMethod: [] as string[],
    contraceptionOther: "",
    complaints: [] as string[],
    pastHistoryDM: false,
    pastHistoryHTN: false,
    pastHistoryHCV: false,
    pastHistoryRHD: false,
    pastHistoryOthers: "",
    allergyYes: false,
    allergyNo: false,
    allergySpecify: "",
    bloodTransfusion: "",
    bloodTransfusionDuration: "",
    surgicalICU: false,
    surgicalOperation: false,
    surgicalOperationDetails: "",
    drugsAntiHTN: false,
    drugsOralHypoglycemic: false,
    drugsAntiepilep: false,
    drugsAntidiuretic: false,
    drugsOther: "",
    familySimilar: false,
    familyHTN: false,
    familyDM: false,
    familyOther: "",
    vitalBPSystolic: undefined,
    vitalBPDiastolic: undefined,
    vitalHR: undefined,
    vitalRBS: undefined,
    vitalTemp: undefined,
    vitalSpo2: undefined,
    cyanosisPeripheral: false,
    cyanosisCentral: false,
    jaundice: false,
    pallor: false,
    weight: "",
    height: "",
    bmi: "",
    diabetesKnown: false,
    diabetesUnknown: false,
    referralIM: false,
    referralCardio: false,
    referralSurgery: false,
    referralOphth: false,
    referralObsGyn: false,
    referralENT: false,
    referralDerma: false,
    referralOrtho: false,
    referralDental: false,
    referralGoHome: false,
  };
}

function capMarital(s: string): string {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/** API / Redux patient → flat form fields (inverse of PatientsModule handleSubmit) */
export function mapAdultPatientToFormData(p: AdultPatient): Record<string, unknown> {
  const sm = p.smoking;
  let smoking = "";
  if (sm?.status === "yes") smoking = "Yes";
  else if (sm?.status === "former") smoking = "Former";
  else if (sm?.status === "no") smoking = "No";

  let menstruation = "";
  if (p.menstruation?.regular === true) menstruation = "Regular";
  else if (p.menstruation?.regular === false) menstruation = "Irregular";

  let contraception = "";
  if (p.contraception?.using === true) contraception = "Yes";
  else if (p.contraception?.using === false) contraception = "No";

  const ph = p.pastHistory;
  const bt = p.bloodTransfusion;
  let bloodTransfusion = "";
  if (bt?.received === true) bloodTransfusion = "Occasional";
  else if (bt?.received === false) bloodTransfusion = "No";

  const hasAllergy = p.allergies?.hasAllergy ?? false;
  const ds = p.diabetesScreening;

  return {
    houseNumber: p.houseNumber ?? "",
    code: p.patientCode ?? "",
    pov: p.pov ?? false,
    patientName: p.patientName ?? "",
    sex: p.sex === "male" ? "M" : p.sex === "female" ? "F" : "",
    age: p.age != null ? String(p.age) : "",
    occupation: p.occupation ?? "",
    mobileNumber: p.mobileNumber ?? "",
    maritalStatus: p.maritalStatus ? capMarital(p.maritalStatus) : "",
    ifMarriedChildren:
      p.ifMarriedChildren != null ? String(p.ifMarriedChildren) : "",
    ageOfYoungest: p.ageOfYoungest != null ? String(p.ageOfYoungest) : "",
    educationLevel: p.educationLevel ?? "",
    smoking,
    smokingRate: sm?.rate ?? "",
    smokingType: sm?.type ?? "",
    smokingOther: sm?.other ?? "",
    smokingCessation:
      sm?.status === "former" || (sm?.cessationYears != null && sm.cessationYears > 0)
        ? "Yes"
        : "No",
    smokingIfYes: sm?.cessationDetails ?? "",
    smokingDuration: sm?.cessationYears != null
      ? String(sm.cessationYears)
      : sm?.durationYears != null
      ? String(sm.durationYears)
      : "",
    menstruation,
    gravidaNumber:
      p.menstruation?.gravidaNumber != null
        ? String(p.menstruation.gravidaNumber)
        : "",
    abortionNumber:
      p.menstruation?.abortionNumber != null
        ? String(p.menstruation.abortionNumber)
        : "",
    contraception,
    contraceptionMethod: p.contraception?.method ?? [],
    contraceptionOther: p.contraception?.other ?? "",
    complaints: p.complaints ?? [],
    pastHistoryDM: ph?.diabetes ?? false,
    pastHistoryHTN: ph?.hypertension ?? false,
    pastHistoryHCV: ph?.HCV ?? false,
    pastHistoryRHD: ph?.RHD ?? false,
    pastHistoryOthers: ph?.others ?? "",
    allergyYes: hasAllergy,
    allergyNo: !hasAllergy,
    allergySpecify: p.allergies?.details ?? "",
    bloodTransfusion,
    bloodTransfusionDuration: bt?.duration ?? "",
    surgicalICU: p.surgery?.ICU ?? false,
    surgicalOperation: p.surgery?.operation ?? false,
    surgicalOperationDetails: p.surgery?.operationDetails ?? "",
    drugsAntiHTN: p.chronicMedications?.antiHTN ?? false,
    drugsOralHypoglycemic: p.chronicMedications?.oralHypoglycemic ?? false,
    drugsAntiepilep: p.chronicMedications?.antiepileptic ?? false,
    drugsAntidiuretic: p.chronicMedications?.antidiuretic ?? false,
    drugsOther: p.chronicMedications?.others ?? "",
    familySimilar: p.familyHistory?.similar ?? false,
    familyHTN: p.familyHistory?.hypertension ?? false,
    familyDM: p.familyHistory?.diabetes ?? false,
    familyOther: p.familyHistory?.others ?? "",
    vitalBPSystolic: p.vitals?.BP ? parseInt(p.vitals.BP.split('/')[0]) : undefined,
    vitalBPDiastolic: p.vitals?.BP ? parseInt(p.vitals.BP.split('/')[1]) : undefined,
    vitalHR: p.vitals?.HR,
    vitalRBS: p.vitals?.RBS,
    vitalTemp: p.vitals?.temperature,
    vitalSpo2: p.vitals?.SpO2,
    cyanosisPeripheral: p.physicalExam?.cyanosis?.peripheral ?? false,
    cyanosisCentral: p.physicalExam?.cyanosis?.central ?? false,
    jaundice: p.physicalExam?.jaundice ?? false,
    pallor: p.physicalExam?.pallor ?? false,
    weight:
      p.anthropometry?.weight != null ? String(p.anthropometry.weight) : "",
    height:
      p.anthropometry?.height != null ? String(p.anthropometry.height) : "",
    bmi: p.anthropometry?.BMI != null ? String(p.anthropometry.BMI) : "",
    diabetesKnown: ds === "known",
    diabetesUnknown: ds === "unknown",
    referralIM: p.referrals?.internalMedicine ?? false,
    referralCardio: p.referrals?.cardiology ?? false,
    referralSurgery: p.referrals?.surgery ?? false,
    referralOphth: p.referrals?.ophthalmology ?? false,
    referralObsGyn: p.referrals?.obstetricGynecology ?? false,
    referralENT: p.referrals?.ENT ?? false,
    referralDerma: p.referrals?.dermatology ?? false,
    referralOrtho: p.referrals?.orthopedics ?? false,
    referralDental: p.referrals?.dental ?? false,
    referralGoHome: p.referrals?.goHome ?? false,
  };
}
