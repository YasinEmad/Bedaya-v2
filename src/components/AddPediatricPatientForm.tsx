import React, { useState, useEffect, useRef } from "react";
import { useDismissOnPointerOutside } from "../hooks/useDismissOnPointerOutside";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetchJson } from "../lib/api";
import { queryKeys, usePediatricComplaintsQuery } from "../lib/queries";
import { DEFAULT_PEDIATRIC_COMPLAINTS, EDUCATION_OPTIONS } from "../constants/commonFormDefaults";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerFooter } from "./ui/drawer";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { Checkbox } from "@ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@ui/radio-group";
import { Textarea } from "@ui/textarea";
import { X, Baby } from "lucide-react";
import { toast } from "sonner";
import { formatValidationMessages } from "../lib/userFacingError";

interface PediatricFormData {
  // Header
  houseNumber: string;
  code: string;
  pov: boolean;
  pharmacy: string;
  // Patient Info
  patientName: string;
  sex: string;
  signature: string;
  age: string;
  fatherOccupation: string;
  mobileNumber: string;
  // Education
  fatherEducation: string;
  motherEducation: string;
  // Birth Info
  orderOfBirth: string;
  birthTerm: string; // "full" or "pre"
  pretermWeeks: string;
  birthMode: string; // "VD" or "CS"
  csWhy: string;
  consanguinity: string;
  nicuAdmission: boolean;
  nicuAdmissionReason: string;
  neonatalNICUReason: string;
  // Complaints - now array of strings (tags)
  complaints: string[];
  // Family History
  familyDM: boolean;
  familyHTN: boolean;
  familySimilarCondition: boolean;
  familySimilarConditionDetails: string;
  familyGeneticDisease: boolean;
  familyGeneticDiseaseDetails: string;
  // Past History
  pastMedical: boolean;
  pastMedicalDetails: string;
  pastAllergy: boolean;
  pastAllergyDetails: string;
  pastICU: boolean;
  pastSurgical: boolean;
  pastSurgicalDetails: string;
  pastBloodTransfusion: boolean;
  // Immunization
  immunization: string; // "uptodate", "delayed", "none"
  // Dietetic History
  dietic: string; // "breast", "artificial", "combined", "weaned"
  // Developmental History
  devGrossMotor: string;
  devFineMotor: string;
  devLanguage: string;
  devSocial: string;
  devSphincters: string;
  // Antenatal History
  antenatalSTORCH: boolean;
  antenatalDisease: boolean;
  antenatalDiseaseDetails: string;
  antenatalIrradiation: boolean;
  antenatalTeratogenicDrugs: boolean;
  antenatalTeratogenicDrugsDetails: string;
  antenatalHospitalization: boolean;
  // Natal History
  prematureRupture: boolean;
  prolongedDelivery: boolean;
  birthPlace: string; // "home", "hospital"
  // Neonatal History
  neonatalNICU: boolean;
  neonatalCyanosis: boolean;
  neonatalJaundice: boolean;
  neonatalPallor: boolean;
  neonatalConvulsions: boolean;
  // Vital Data
  vitalHR: string;
  vitalRR: string;
  vitalBP: string;
  vitalBPSystolic: string;
  vitalBPDiastolic: string;
  vitalTemp: string;
  vitalCRT: string;
  vitalRBS: string;
  vitalHb: string;
  // Screening
  spo2: string;
  ricketsScreeningResult: string;
  parasitesScreeningResult: string;
  // Complexions
  pallor: boolean;
  jaundice: boolean;
  cyanosisCentral: boolean;
  cyanosisPeripheral: boolean;
  // Anthropometry
  weight: string;
  height: string;
  ofc: string;
  weightForAge: string;
  heightForAge: string;
  weightForHeight: string;
  deformity: boolean;
  deformityDetails: string;
  // Local Examination
  cardiacExamination: string;
  chestExamination: string;
  abdominalExamination: string;
  tonsilsExamination: string;
  generalExamination: string;
  // Referral to other clinics
  referralENT: boolean;
  referralCardio: boolean;
  referralOphthalmology: boolean;
  referralDerma: boolean;
  referralDental: boolean;
  referralSurgery: boolean;
  referralGyn: boolean;
  referralPharmacy: boolean;
  referralGoHome: boolean;
  referralOther: boolean;
  referralPediatrics: boolean;
}

interface AddPediatricPatientFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: PediatricFormData) => void;
  isSubmitting?: boolean;
  initialData?: Partial<PediatricFormData>;
}

const INITIAL_PEDIATRIC_FORM_DATA: PediatricFormData = {
  houseNumber: "",
  code: "",
  pov: false,
  pharmacy: "",
  patientName: "",
  sex: "",
  signature: "",
  age: "",
  fatherOccupation: "",
  mobileNumber: "",
  fatherEducation: "",
  motherEducation: "",
  orderOfBirth: "",
  birthTerm: "",
  pretermWeeks: "",
  birthMode: "",
  csWhy: "",
  consanguinity: "",
  nicuAdmission: false,
  nicuAdmissionReason: "",
  neonatalNICUReason: "",
  complaints: [],
  familyDM: false,
  familyHTN: false,
  familySimilarCondition: false,
  familySimilarConditionDetails: "",
  familyGeneticDisease: false,
  familyGeneticDiseaseDetails: "",
  pastMedical: false,
  pastMedicalDetails: "",
  pastAllergy: false,
  pastAllergyDetails: "",
  pastICU: false,
  pastSurgical: false,
  pastSurgicalDetails: "",
  pastBloodTransfusion: false,
  immunization: "",
  dietic: "",
  devGrossMotor: "",
  devFineMotor: "",
  devLanguage: "",
  devSocial: "",
  devSphincters: "",
  antenatalSTORCH: false,
  antenatalDisease: false,
  antenatalDiseaseDetails: "",
  antenatalIrradiation: false,
  antenatalTeratogenicDrugs: false,
  antenatalTeratogenicDrugsDetails: "",
  antenatalHospitalization: false,
  prematureRupture: false,
  prolongedDelivery: false,
  birthPlace: "",
  neonatalNICU: false,
  neonatalCyanosis: false,
  neonatalJaundice: false,
  neonatalPallor: false,
  neonatalConvulsions: false,
  vitalHR: "",
  vitalRR: "",
  vitalBP: "",
  vitalBPSystolic: "",
  vitalBPDiastolic: "",
  vitalTemp: "",
  vitalCRT: "",
  vitalRBS: "",
  vitalHb: "",
  spo2: "",
  ricketsScreeningResult: "",
  parasitesScreeningResult: "",
  pallor: false,
  jaundice: false,
  cyanosisCentral: false,
  cyanosisPeripheral: false,
  weight: "",
  height: "",
  ofc: "",
  weightForAge: "",
  heightForAge: "",
  weightForHeight: "",
  deformity: false,
  deformityDetails: "",
  cardiacExamination: "",
  chestExamination: "",
  abdominalExamination: "",
  tonsilsExamination: "",
  generalExamination: "",
  referralENT: false,
  referralCardio: false,
  referralOphthalmology: false,
  referralDerma: false,
  referralDental: false,
  referralSurgery: false,
  referralGyn: false,
  referralPharmacy: false,
  referralGoHome: false,
  referralOther: false,
  referralPediatrics: true,
};

export function AddPediatricPatientForm({ open, onOpenChange, onSubmit, isSubmitting = false, initialData }: AddPediatricPatientFormProps) {
  const queryClient = useQueryClient();
  const complaintsQuery = usePediatricComplaintsQuery();
  const pediatricComplaints = complaintsQuery.data ?? DEFAULT_PEDIATRIC_COMPLAINTS;
  const educationOptions = EDUCATION_OPTIONS;

  const saveNewComplaintMutation = useMutation({
    mutationFn: (complaint: string) =>
      apiFetchJson<{ data: string }>("/api/v1/common/complaints/pediatric", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ complaint }),
      }),
    onMutate: async (complaint) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.common.pediatricComplaints });
      const prev = queryClient.getQueryData<string[]>(queryKeys.common.pediatricComplaints);
      queryClient.setQueryData(queryKeys.common.pediatricComplaints, (old: string[] | undefined) => {
        const base = old ?? DEFAULT_PEDIATRIC_COMPLAINTS;
        if (base.some((c) => c.toLowerCase() === complaint.toLowerCase())) return base;
        return [...base, complaint];
      });
      return { prev };
    },
    onError: (_e, _c, ctx) => {
      if (ctx?.prev !== undefined) {
        queryClient.setQueryData(queryKeys.common.pediatricComplaints, ctx.prev);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.common.pediatricComplaints });
    },
  });

  const [formData, setFormData] = useState<PediatricFormData>(INITIAL_PEDIATRIC_FORM_DATA);
  const [complaintSearch, setComplaintSearch] = useState("");
  const [showComplaintDropdown, setShowComplaintDropdown] = useState(false);
  const [requiredFieldErrors, setRequiredFieldErrors] = useState<Partial<Record<"houseNumber" | "code" | "patientName" | "sex" | "mobileNumber", boolean>>>({});
  const [validationErrors, setValidationErrors] = useState<Partial<Record<"houseNumber" | "code" | "mobileNumber", string>>>({});
  const clinicReferralKeys = [
    "referralENT",
    "referralCardio",
    "referralOphthalmology",
    "referralDerma",
    "referralDental",
    "referralSurgery",
    "referralGyn",
    "referralPharmacy",
    "referralOther",
  ] as const;
  const previousClinicReferralsRef = useRef<Partial<Record<(typeof clinicReferralKeys)[number], boolean>> | null>(null);
  const complaintComboRef = useRef<HTMLDivElement>(null);
  useDismissOnPointerOutside(
    showComplaintDropdown,
    complaintComboRef,
    () => setShowComplaintDropdown(false)
  );

  useEffect(() => {
    if (!open) {
      setShowComplaintDropdown(false);
      setComplaintSearch("");
    } else {
      void queryClient.invalidateQueries({ queryKey: queryKeys.common.pediatricComplaints });
    }
  }, [open, queryClient]);

  useEffect(() => {
    if (!open) return;
    if (initialData) {
      // Map API response format to form format
      const vitals = (initialData as any).vitals || {};
      const anthropometry = (initialData as any).anthropometry || {};
      const referrals = (initialData as any).referrals || {};
      
      // Convert sex from 'male'/'female' to 'M'/'F' for form
      let sexValue = initialData.sex || '';
      if (sexValue === 'male') sexValue = 'M';
      else if (sexValue === 'female') sexValue = 'F';
      
      // Convert birth mode from old format (booleans) to new format (string)
      let birthModeValue = (initialData as any).birthMode || '';
      if (!birthModeValue && (initialData as any).birthModeCS) {
        birthModeValue = 'CS';
      } else if (!birthModeValue && (initialData as any).birthModeVD) {
        birthModeValue = 'VD';
      }
      
      const mappedData: PediatricFormData = {
        ...INITIAL_PEDIATRIC_FORM_DATA,
        ...initialData,
        code: (initialData as any).patientCode || initialData.code || '',
        sex: sexValue,
        birthMode: birthModeValue,
        // Map vitals from nested object to flat fields
        vitalHR: vitals.HR ? String(vitals.HR) : '',
        vitalRR: vitals.RR ? String(vitals.RR) : '',
        vitalBP: vitals.BP || '',
        vitalBPSystolic: (() => {
          const bpValue = String(vitals.BP || '');
          return bpValue.split('/')[0]?.trim() || '';
        })(),
        vitalBPDiastolic: (() => {
          const bpValue = String(vitals.BP || '');
          return bpValue.split('/')[1]?.trim() || '';
        })(),
        vitalTemp: vitals.temperature ? String(vitals.temperature) : '',
        vitalCRT: vitals.CRT ? String(vitals.CRT) : '',
        vitalRBS: vitals.RBS ? String(vitals.RBS) : '',
        vitalHb: vitals.Hb ? String(vitals.Hb) : '',
        // Map anthropometry from nested object to flat fields
        weight: anthropometry.weight ? String(anthropometry.weight) : '',
        height: anthropometry.height ? String(anthropometry.height) : '',
        ofc: anthropometry.ofc ? String(anthropometry.ofc) : '',
        weightForAge: anthropometry.weightForAge || '',
        heightForAge: anthropometry.heightForAge || '',
        weightForHeight: anthropometry.weightForHeight || '',
        deformity: anthropometry.deformity || false,
        deformityDetails: anthropometry.deformityDetails || (initialData as any).deformityDetails || '',
        // Map referrals from nested object to individual boolean fields
        referralENT: referrals.ENT || false,
        referralCardio: referrals.cardiology || false,
        referralOphthalmology: referrals.ophthalmology || false,
        referralDerma: referrals.dermatology || false,
        referralDental: referrals.dental || false,
        referralSurgery: referrals.surgery || false,
        referralGyn: referrals.obstetricGynecology || referrals.gynecology || false,
        referralPharmacy: referrals.pharmacy || false,
        referralGoHome: referrals.goHome || false,
        referralOther: referrals.other || false,
        referralPediatrics: true,
        neonatalNICUReason: (initialData as any).neonatalNICUReason || "",
      };
      setFormData(mappedData);
    } else {
      setFormData(INITIAL_PEDIATRIC_FORM_DATA);
    }
  }, [open, initialData]);

  const validateField = (field: "houseNumber" | "code" | "mobileNumber", value: string) => {
    const trimmed = value.trim();
    if (field === "houseNumber") {
      if (!trimmed) return "House number is required";
      if (!/^[A-Za-z0-9\s]+$/.test(value)) return "House number may contain only letters and numbers";
      return "";
    }

    if (field === "code") {
      if (!trimmed) return "Code is required";
      if (!/^[0-9]+$/.test(value)) return "Code must contain only digits";
      return "";
    }

    if (field === "mobileNumber") {
      if (!trimmed) return "Mobile number is required";
      if (!/^[0-9]{11}$/.test(value)) return "Mobile number must be exactly 11 digits";
      return "";
    }

    return "";
  };

  const handleInputChange = (field: keyof PediatricFormData, value: any) => {
    const numericFields = new Set<keyof PediatricFormData>([
      "code",
      "mobileNumber",
      "vitalHR",
      "vitalRR",
      "vitalTemp",
      "vitalCRT",
      "vitalRBS",
      "vitalHb",
      "spo2",
      "vitalBPSystolic",
      "vitalBPDiastolic",
    ]);
    const nextValue = numericFields.has(field)
      ? String(value).replace(/\D/g, "").slice(field === "mobileNumber" ? 11 : undefined)
      : value;
    setFormData(prev => ({ ...prev, [field]: nextValue }));
    if (field in requiredFieldErrors) {
      setRequiredFieldErrors((prev) => ({ ...prev, [field]: false }));
    }
    if (field === "houseNumber" || field === "code" || field === "mobileNumber") {
      setValidationErrors((prev) => ({
        ...prev,
        [field]: validateField(field, String(nextValue)),
      }));
    }
  };

  const handleCheckboxChange = (field: keyof PediatricFormData, checked: boolean | "indeterminate") => {
    const nextChecked = checked === true;
    setFormData(prev => ({
      ...prev,
      [field]: nextChecked,
      ...(field === "nicuAdmission" && !nextChecked ? { nicuAdmissionReason: "" } : {}),
      ...(field === "neonatalNICU" && !nextChecked ? { neonatalNICUReason: "" } : {}),
    }));
    if (field === "sex") {
      setRequiredFieldErrors((prev) => ({ ...prev, sex: false }));
    }

    // Referral mutual exclusivity: either clinics OR Go Home, not both.
    // If Go Home gets unchecked, restore previous clinic selections.
    if (field === "referralGoHome") {
      setFormData((prev) => {
        if (nextChecked) {
          previousClinicReferralsRef.current = Object.fromEntries(
            clinicReferralKeys.map((key) => [key, Boolean(prev[key])]),
          ) as Partial<Record<(typeof clinicReferralKeys)[number], boolean>>;
          const updates: Partial<PediatricFormData> = { referralGoHome: true };
          clinicReferralKeys.forEach((key) => {
            updates[key] = false;
          });
          return { ...prev, ...updates };
        }
        const restored = previousClinicReferralsRef.current ?? {};
        const updates: Partial<PediatricFormData> = { referralGoHome: false };
        clinicReferralKeys.forEach((key) => {
          updates[key] = Boolean(restored[key]);
        });
        return { ...prev, ...updates };
      });
      return;
    }

    if (clinicReferralKeys.includes(field as any) && nextChecked) {
      setFormData((prev) => ({ ...prev, referralGoHome: false }));
    }
  };



  const addComplaint = (complaint: string) => {
    const normalizedComplaint = complaint.trim();
    if (!normalizedComplaint) return;
    
    const alreadySelected = formData.complaints.some(
      (item) => item.toLowerCase() === normalizedComplaint.toLowerCase(),
    );
    
    if (!alreadySelected) {
      // Add to form data immediately
      setFormData(prev => ({
        ...prev,
        complaints: [...prev.complaints, normalizedComplaint]
      }));
      
      // Check if complaint exists in list
      const existsInDefaults = pediatricComplaints.some(
        (item) => item.toLowerCase() === normalizedComplaint.toLowerCase(),
      );
      
      if (!existsInDefaults) {
        saveNewComplaintMutation.mutate(normalizedComplaint, {
          onSuccess: () => {
            toast.success(`Diagnosis "${normalizedComplaint}" added to system`);
          },
          onError: (err: unknown) => {
            toast.error(`Failed to save diagnosis: ${err instanceof Error ? err.message : "Unknown error"}`);
          },
        });
      }
    }
    setComplaintSearch("");
    setShowComplaintDropdown(false);
  };

  const removeComplaint = (complaint: string) => {
    setFormData(prev => ({
      ...prev,
      complaints: prev.complaints.filter(c => c !== complaint)
    }));
  };

  const filteredComplaints = pediatricComplaints.filter(c =>
    c.toLowerCase().includes(complaintSearch.toLowerCase()) &&
    !formData.complaints.includes(c)
  );
  const normalizedComplaintSearch = complaintSearch.trim();
  const exactMatchedComplaint = pediatricComplaints.find(
    (c) => c.toLowerCase() === normalizedComplaintSearch.toLowerCase(),
  );
  const complaintAlreadySelected = formData.complaints.some(
    (c) => c.toLowerCase() === normalizedComplaintSearch.toLowerCase(),
  );
  const canAddCustomComplaint =
    normalizedComplaintSearch.length > 0 &&
    !exactMatchedComplaint &&
    !complaintAlreadySelected;

  const handleComplaintInputConfirm = () => {
    if (!normalizedComplaintSearch) return;
    if (exactMatchedComplaint && !complaintAlreadySelected) {
      addComplaint(exactMatchedComplaint);
      return;
    }
    if (canAddCustomComplaint) {
      addComplaint(normalizedComplaintSearch);
    }
  };

  const handleSubmit = () => {
    const nextErrors = {
      houseNumber: !formData.houseNumber.trim(),
      code: !formData.code.trim(),
      patientName: !formData.patientName.trim(),
      sex: !formData.sex.trim(),
      mobileNumber: !formData.mobileNumber.trim(),
    };
    const nextValidationErrors = {
      houseNumber: validateField("houseNumber", formData.houseNumber),
      code: validateField("code", formData.code),
      mobileNumber: validateField("mobileNumber", formData.mobileNumber),
    };

    setRequiredFieldErrors(nextErrors);
    setValidationErrors(nextValidationErrors);

    const invalidMessages = [
      ...Object.values(nextValidationErrors).filter(Boolean),
      ...(nextErrors.patientName ? ["Patient name is required"] : []),
      ...(nextErrors.sex ? ["Sex is required"] : []),
    ];

    if (Object.values(nextErrors).some(Boolean) || invalidMessages.length > 0) {
      const payload = formatValidationMessages(invalidMessages);
      toast.error(payload.title, { description: payload.description });
      return;
    }

    const submitData = {
      ...formData,
      vitalBP: formData.vitalBPSystolic && formData.vitalBPDiastolic
        ? `${formData.vitalBPSystolic}/${formData.vitalBPDiastolic}`
        : formData.vitalBP,
    };

    onSubmit(submitData);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent fullscreen className="p-0 gap-0 bg-white">
        <DrawerHeader className="px-6 py-4 border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-pink-600 rounded-lg flex items-center justify-center flex-shrink-0">
                <Baby className="w-5 h-5 text-white" />
              </div>
              <div>
                <DrawerTitle className="text-xl font-semibold text-slate-900">
                  Bedaya Medical Caravan - Pediatric Sheet
                </DrawerTitle>
                <DrawerDescription className="text-sm text-slate-500 mt-1">
                  Complete all required fields for pediatric patient registration
                </DrawerDescription>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)}>
              <X className="w-5 h-5" />
            </Button>
          </div>
        </DrawerHeader>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="space-y-6 max-w-full">
            
            {/* Header Info */}
            <div className="grid grid-cols-3 gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">
                  House Number: <span className="text-red-600">*</span>
                </Label>
                <div className="flex flex-col">
                  <Input 
                    value={formData.houseNumber}
                    onChange={(e) => handleInputChange("houseNumber", e.target.value)}
                    className={`h-8 text-sm w-32 ${validationErrors.houseNumber || requiredFieldErrors.houseNumber ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                  />
                  {(validationErrors.houseNumber || requiredFieldErrors.houseNumber) && (
                    <p className="text-xs text-red-600 mt-1">
                      {validationErrors.houseNumber || "House number is required."}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">
                  Code: <span className="text-red-600">*</span>
                </Label>
                <div className="flex flex-col">
                  <Input 
                    value={formData.code}
                    onChange={(e) => handleInputChange("code", e.target.value)}
                    inputMode="numeric"
                    className={`h-8 text-sm w-32 ${validationErrors.code || requiredFieldErrors.code ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                  />
                  {(validationErrors.code || requiredFieldErrors.code) && (
                    <p className="text-xs text-red-600 mt-1">
                      {validationErrors.code || "Code is required."}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">Pov:</Label>
                <Checkbox 
                  checked={formData.pov}
                  onCheckedChange={(checked) => handleCheckboxChange("pov", checked as boolean)}
                />
              </div>
            </div>

            {/* Patient Info */}
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">
                  Patient&apos;s Name: <span className="text-red-600">*</span>
                </Label>
                <Input 
                  value={formData.patientName}
                  onChange={(e) => handleInputChange("patientName", e.target.value)}
                  className={`h-8 text-sm flex-1 ${requiredFieldErrors.patientName ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                  placeholder="Full name..."
                />
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">
                  Sex: <span className="text-red-600">*</span>
                </Label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.sex === "M"}
                    onCheckedChange={(checked) => handleInputChange("sex", checked ? "M" : "")}
                  />
                  <span className="text-sm font-medium">M</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.sex === "F"}
                    onCheckedChange={(checked) => handleInputChange("sex", checked ? "F" : "")}
                  />
                  <span className="text-sm font-medium">F</span>
                </label>
                {requiredFieldErrors.sex && (
                  <span className="text-xs text-red-600">Required</span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">Age:</Label>
                <Input 
                  value={formData.age}
                  onChange={(e) => handleInputChange("age", e.target.value)}
                  className="h-8 text-sm max-w-[20%]"
                />
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap ml-4">Father Occupation:</Label>
                <Input 
                  value={formData.fatherOccupation}
                  onChange={(e) => handleInputChange("fatherOccupation", e.target.value)}
                  className="h-8 text-sm max-w-[20%]"
                />
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap ml-4">
                  Mobile Number: <span className="text-red-600">*</span>
                </Label>
                <div className="flex flex-col">
                  <Input 
                    value={formData.mobileNumber}
                    onChange={(e) => handleInputChange("mobileNumber", e.target.value)}
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    className={`h-8 text-sm w-40 ${validationErrors.mobileNumber || requiredFieldErrors.mobileNumber ? "border-red-500 focus-visible:ring-red-500" : ""}`}
                    placeholder="0"
                  />
                  {(validationErrors.mobileNumber || requiredFieldErrors.mobileNumber) && (
                    <p className="text-xs text-red-600 mt-1">
                      {validationErrors.mobileNumber || "Mobile number is required."}
                    </p>
                  )}
                </div>
              </div>

              {/* Father Education */}
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">Father Education:</Label>
                <RadioGroup 
                  onValueChange={(value) => handleInputChange("fatherEducation", value)} 
                  value={formData.fatherEducation}
                  className="flex flex-wrap gap-4"
                >
                  {educationOptions.map(option => (
                    <div key={`father-${option}`} className="flex items-center space-x-1.5 cursor-pointer">
                      <RadioGroupItem value={option} id={`father-${option}`} />
                      <Label htmlFor={`father-${option}`} className="text-sm font-normal cursor-pointer">{option}</Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>

              {/* Mother Education */}
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">Mother Education:</Label>
                <RadioGroup 
                  onValueChange={(value) => handleInputChange("motherEducation", value)} 
                  value={formData.motherEducation}
                  className="flex flex-wrap gap-4"
                >
                  {educationOptions.map(option => (
                    <div key={`mother-${option}`} className="flex items-center space-x-1.5 cursor-pointer">
                      <RadioGroupItem value={option} id={`mother-${option}`} />
                      <Label htmlFor={`mother-${option}`} className="text-sm font-normal cursor-pointer">{option}</Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>
              
              {/* Horizontal Divider */}
              <div className="border-b border-slate-200"></div>

              {/* Birth Info */}
              <div className="flex items-center gap-3">
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">Order of Birth:</Label>
                <Input 
                  value={formData.orderOfBirth}
                  onChange={(e) => handleInputChange("orderOfBirth", e.target.value)}
                  className="h-8 text-sm max-w-[20%]"
                />
                <div className="flex items-center gap-4 ml-4">
                  <RadioGroup 
                    onValueChange={(value) => handleInputChange("birthTerm", value)} 
                    value={formData.birthTerm}
                    className="flex items-center gap-4"
                  >
                    <div className="flex items-center space-x-1.5">
                      <RadioGroupItem value="full" id="term-full" />
                      <Label htmlFor="term-full" className="text-sm font-normal">Full Term</Label>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <RadioGroupItem value="pre" id="term-pre" />
                      <Label htmlFor="term-pre" className="text-sm font-normal">Preterm</Label>
                    </div>
                  </RadioGroup>
                </div>
                
                {formData.birthTerm === "pre" && (
                  <Input 
                    value={formData.pretermWeeks}
                    onChange={(e) => handleInputChange("pretermWeeks", e.target.value)}
                    className="h-8 text-sm max-w-[80px]"
                    placeholder="weeks"
                  />
                )}
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap ml-4">Birth Mode:</Label>
                <RadioGroup value={formData.birthMode} onValueChange={(value) => handleInputChange("birthMode", value)}>
                  <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-1.5">
                      <RadioGroupItem value="VD" id="mode-vd" />
                      <Label htmlFor="mode-vd" className="text-sm font-normal">V.D</Label>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <RadioGroupItem value="CS" id="mode-cs" />
                      <Label htmlFor="mode-cs" className="text-sm font-normal">C.S</Label>
                    </div>
                  </div>
                </RadioGroup>
                {formData.birthMode === "CS" && (
                  <>
                    <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">(why):</Label>
                    <Input 
                      value={formData.csWhy}
                      onChange={(e) => handleInputChange("csWhy", e.target.value)}
                      className="h-8 text-sm w-48"
                    />
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <Label htmlFor="consanguinity-select" className="text-xs font-medium text-slate-700 whitespace-nowrap">
                    Consanguinity:
                  </Label>
                  <select
                    id="consanguinity-select"
                    value={formData.consanguinity}
                    onChange={(e) => handleInputChange("consanguinity", e.target.value)}
                    className="h-9 text-xs text-slate-900 w-40 rounded-md border border-slate-300 bg-white px-3 outline-none transition focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  >
                    <option value="">Select</option>
                    <option value="First">First</option>
                    <option value="Second">Second</option>
                  </select>
                </div>
                <label className="flex items-center space-x-2 cursor-pointer ml-0">
                  <Checkbox 
                    checked={Boolean(formData.nicuAdmission)}
                    onCheckedChange={(checked) => handleCheckboxChange("nicuAdmission", checked)}
                  />
                  <span className="text-xs font-medium text-slate-700">NICU Admission</span>
                </label>
              </div>
              
              {formData.nicuAdmission && (
                <div className="flex items-center gap-3 mt-2">
                  <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">Why and How Long?</Label>
                  <Input 
                    value={formData.nicuAdmissionReason}
                    onChange={(e) => handleInputChange("nicuAdmissionReason", e.target.value)}
                    className="h-8 text-sm flex-1"
                    placeholder="Reason and duration..."
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 mt-3">
              <Label className="text-xs font-medium text-slate-700 w-32">Neonatal History</Label>
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <Checkbox 
                  checked={Boolean(formData.neonatalNICU)}
                  onCheckedChange={(checked) => handleCheckboxChange("neonatalNICU", checked)}
                />
                <span className="text-sm">NICU</span>
              </label>
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <Checkbox 
                  checked={Boolean(formData.neonatalCyanosis)}
                  onCheckedChange={(checked) => handleCheckboxChange("neonatalCyanosis", checked)}
                />
                <span className="text-sm">Cyanosis</span>
              </label>
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <Checkbox 
                  checked={Boolean(formData.neonatalJaundice)}
                  onCheckedChange={(checked) => handleCheckboxChange("neonatalJaundice", checked)}
                />
                <span className="text-sm">Jaundice</span>
              </label>
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <Checkbox 
                  checked={Boolean(formData.neonatalPallor)}
                  onCheckedChange={(checked) => handleCheckboxChange("neonatalPallor", checked)}
                />
                <span className="text-sm">Pallor</span>
              </label>
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <Checkbox 
                  checked={Boolean(formData.neonatalConvulsions)}
                  onCheckedChange={(checked) => handleCheckboxChange("neonatalConvulsions", checked)}
                />
                <span className="text-sm">Convulsions</span>
              </label>
            </div>
            {formData.neonatalNICU && (
              <div className="flex items-center gap-3 mt-2">
                <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">NICU Reason</Label>
                <Input
                  value={formData.neonatalNICUReason}
                  onChange={(e) => handleInputChange("neonatalNICUReason", e.target.value)}
                  className="h-8 text-sm flex-1"
                  placeholder="Enter NICU reason..."
                />
              </div>
            )}

            {/* Complaints Section - Tag System */}
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Complaints / Diagnoses</h3>
              </div>
              
              <div className="relative" ref={complaintComboRef}>
                <Input 
                  value={complaintSearch}
                  onChange={(e) => {
                    setComplaintSearch(e.target.value);
                    setShowComplaintDropdown(true);
                  }}
                  onFocus={() => setShowComplaintDropdown(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleComplaintInputConfirm();
                    }
                  }}
                  className="h-9 text-sm"
                  placeholder="Search complaints or type a new one and press Enter..."
                  autoComplete="off"
                />
                
                {showComplaintDropdown && (filteredComplaints.length > 0 || canAddCustomComplaint) && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-auto">
                    {canAddCustomComplaint && (
                      <button
                        type="button"
                        onClick={() => addComplaint(normalizedComplaintSearch)}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 cursor-pointer text-sm border-b border-slate-100"
                      >
                        Add &quot;{normalizedComplaintSearch}&quot;
                      </button>
                    )}
                    {filteredComplaints.map(complaint => (
                      <div
                        key={complaint}
                        onClick={() => addComplaint(complaint)}
                        className="px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm"
                      >
                        {complaint}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Select an existing complaint or type a new complaint and press Enter to add it.
              </p>
              
              {formData.complaints.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {formData.complaints.map(complaint => (
                    <div
                      key={complaint}
                      className="inline-flex items-center space-x-1.5 bg-blue-50 text-blue-700 px-3 py-1.5 rounded-full text-sm border border-blue-200"
                    >
                      <span>{complaint}</span>
                      <button
                        type="button"
                        onClick={() => removeComplaint(complaint)}
                        className="hover:bg-blue-100 rounded-full p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Family and Past History */}
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Family History & Past History</h3>
              
              <div className="flex items-center gap-4 flex-wrap">
                <Label className="text-xs font-medium text-slate-700">Family History:</Label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.familyDM}
                    onCheckedChange={(checked) => handleCheckboxChange("familyDM", checked as boolean)}
                  />
                  <span className="text-sm">DM</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.familyHTN}
                    onCheckedChange={(checked) => handleCheckboxChange("familyHTN", checked as boolean)}
                  />
                  <span className="text-sm">HTN</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.familySimilarCondition}
                    onCheckedChange={(checked) => handleCheckboxChange("familySimilarCondition", checked as boolean)}
                  />
                  <span className="text-sm">Similar Condition</span>
                </label>
                {formData.familySimilarCondition && (
                  <Input 
                    value={formData.familySimilarConditionDetails}
                    onChange={(e) => handleInputChange("familySimilarConditionDetails", e.target.value)}
                    className="h-8 text-sm max-w-[25%]"
                    placeholder="Details..."
                  />
                )}
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.familyGeneticDisease}
                    onCheckedChange={(checked) => handleCheckboxChange("familyGeneticDisease", checked as boolean)}
                  />
                  <span className="text-sm">Genetic Disease</span>
                </label>
                {formData.familyGeneticDisease && (
                  <Input 
                    value={formData.familyGeneticDiseaseDetails}
                    onChange={(e) => handleInputChange("familyGeneticDiseaseDetails", e.target.value)}
                    className="h-8 text-sm max-w-[25%]"
                    placeholder="Details..."
                  />
                )}
              </div>

              <div className="flex items-center gap-4 flex-wrap">
                <Label className="text-xs font-medium text-slate-700">Past History:</Label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.pastMedical}
                    onCheckedChange={(checked) => handleCheckboxChange("pastMedical", checked as boolean)}
                  />
                  <span className="text-sm">Medical</span>
                </label>
                {formData.pastMedical && (
                  <Input 
                    value={formData.pastMedicalDetails}
                    onChange={(e) => handleInputChange("pastMedicalDetails", e.target.value)}
                    className="h-8 text-sm max-w-[25%]"
                    placeholder="Details..."
                  />
                )}
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.pastAllergy}
                    onCheckedChange={(checked) => handleCheckboxChange("pastAllergy", checked as boolean)}
                  />
                  <span className="text-sm">Allergy</span>
                </label>
                {formData.pastAllergy && (
                  <Input 
                    value={formData.pastAllergyDetails}
                    onChange={(e) => handleInputChange("pastAllergyDetails", e.target.value)}
                    className="h-8 text-sm max-w-[25%]"
                    placeholder="Details..."
                  />
                )}
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.pastICU}
                    onCheckedChange={(checked) => handleCheckboxChange("pastICU", checked as boolean)}
                  />
                  <span className="text-sm">ICU</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.pastSurgical}
                    onCheckedChange={(checked) => handleCheckboxChange("pastSurgical", checked as boolean)}
                  />
                  <span className="text-sm">Surgical</span>
                </label>
                {formData.pastSurgical && (
                  <Input 
                    value={formData.pastSurgicalDetails}
                    onChange={(e) => handleInputChange("pastSurgicalDetails", e.target.value)}
                    className="h-8 text-sm max-w-[25%]"
                    placeholder="Details..."
                  />
                )}
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.pastBloodTransfusion}
                    onCheckedChange={(checked) => handleCheckboxChange("pastBloodTransfusion", checked as boolean)}
                  />
                  <span className="text-sm">Blood Transfusion</span>
                </label>
              </div>
            </div>

            {/* Medical History Sections */}
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Medical History</h3>
              
              {/* Immunization History */}
              <div className="flex items-center gap-3">
                <Label className="text-xs font-medium text-slate-700 w-32">Immunization History</Label>
                <RadioGroup 
                  onValueChange={(value) => handleInputChange("immunization", value)} 
                  value={formData.immunization}
                  className="flex items-center gap-4"
                >
                  <div className="flex items-center space-x-1.5">
                    <RadioGroupItem value="uptodate" id="imm-uptodate" />
                    <Label htmlFor="imm-uptodate" className="text-sm font-normal">Up To Date</Label>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <RadioGroupItem value="delayed" id="imm-delayed" />
                    <Label htmlFor="imm-delayed" className="text-sm font-normal">Delayed</Label>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <RadioGroupItem value="none" id="imm-none" />
                    <Label htmlFor="imm-none" className="text-sm font-normal">Didn&apos;t Receive Any Vaccinations</Label>
                  </div>
                </RadioGroup>
              </div>

              {/* Dietetic History */}
              <div className="flex items-center gap-3">
                <Label className="text-xs font-medium text-slate-700 w-32">Dietetic History</Label>
                <RadioGroup 
                  onValueChange={(value) => handleInputChange("dietic", value)} 
                  value={formData.dietic}
                  className="flex items-center gap-4"
                >
                  <div className="flex items-center space-x-1.5">
                    <RadioGroupItem value="breast" id="diet-breast" />
                    <Label htmlFor="diet-breast" className="text-sm font-normal">Breast Feeding</Label>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <RadioGroupItem value="artificial" id="diet-artificial" />
                    <Label htmlFor="diet-artificial" className="text-sm font-normal">Artificial Feeding</Label>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <RadioGroupItem value="combined" id="diet-combined" />
                    <Label htmlFor="diet-combined" className="text-sm font-normal">Combined</Label>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <RadioGroupItem value="weaned" id="diet-weaned" />
                    <Label htmlFor="diet-weaned" className="text-sm font-normal">Weaned</Label>
                  </div>
                </RadioGroup>
              </div>

              {/* Developmental History */}
              <div className="flex items-center gap-3">
                <Label className="text-xs font-medium text-slate-700 w-32">Developmental History</Label>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-slate-700">Gross Motor</span>
                  <Input 
                    value={formData.devGrossMotor}
                    onChange={(e) => handleInputChange("devGrossMotor", e.target.value)}
                    className="h-7 text-sm w-20"
                  />
                  <span className="text-slate-700">Fine Motor</span>
                  <Input 
                    value={formData.devFineMotor}
                    onChange={(e) => handleInputChange("devFineMotor", e.target.value)}
                    className="h-7 text-sm w-20"
                  />
                  <span className="text-slate-700">Language</span>
                  <Input 
                    value={formData.devLanguage}
                    onChange={(e) => handleInputChange("devLanguage", e.target.value)}
                    className="h-7 text-sm w-20"
                  />
                  <span className="text-slate-700">Social</span>
                  <Input 
                    value={formData.devSocial}
                    onChange={(e) => handleInputChange("devSocial", e.target.value)}
                    className="h-7 text-sm w-20"
                  />
                  <span className="text-slate-700">Sphincters</span>
                  <Input 
                    value={formData.devSphincters}
                    onChange={(e) => handleInputChange("devSphincters", e.target.value)}
                    className="h-7 text-sm w-20"
                  />
                </div>
              </div>

              {/* Antenatal History */}
              <div className="flex items-center gap-3 flex-wrap">
                <Label className="text-xs font-medium text-slate-700 w-32">Antenatal History</Label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.antenatalSTORCH}
                    onCheckedChange={(checked) => handleCheckboxChange("antenatalSTORCH", checked as boolean)}
                  />
                  <span className="text-sm">STORCH</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.antenatalDisease}
                    onCheckedChange={(checked) => handleCheckboxChange("antenatalDisease", checked as boolean)}
                  />
                  <span className="text-sm">Disease</span>
                </label>
                {formData.antenatalDisease && (
                  <Input 
                    value={formData.antenatalDiseaseDetails}
                    onChange={(e) => handleInputChange("antenatalDiseaseDetails", e.target.value)}
                    className="h-8 text-sm max-w-[25%]"
                    placeholder="Specify disease..."
                  />
                )}
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.antenatalIrradiation}
                    onCheckedChange={(checked) => handleCheckboxChange("antenatalIrradiation", checked as boolean)}
                  />
                  <span className="text-sm">Irradiation</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.antenatalTeratogenicDrugs}
                    onCheckedChange={(checked) => handleCheckboxChange("antenatalTeratogenicDrugs", checked as boolean)}
                  />
                  <span className="text-sm">Teratogenic Drugs</span>
                </label>
                {formData.antenatalTeratogenicDrugs && (
                  <Input 
                    value={formData.antenatalTeratogenicDrugsDetails}
                    onChange={(e) => handleInputChange("antenatalTeratogenicDrugsDetails", e.target.value)}
                    className="h-8 text-sm max-w-[25%]"
                    placeholder="Specify drugs..."
                  />
                )}
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.antenatalHospitalization}
                    onCheckedChange={(checked) => handleCheckboxChange("antenatalHospitalization", checked as boolean)}
                  />
                  <span className="text-sm">Hospitalization</span>
                </label>
              </div>

              {/* Natal History */}
              <div className="flex items-center gap-3">
                <Label className="text-xs font-medium text-slate-700 w-32">Natal History</Label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.prematureRupture}
                    onCheckedChange={(checked) => handleCheckboxChange("prematureRupture", checked as boolean)}
                  />
                  <span className="text-sm">Premature Rupture Of Membranes</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <Checkbox 
                    checked={formData.prolongedDelivery}
                    onCheckedChange={(checked) => handleCheckboxChange("prolongedDelivery", checked as boolean)}
                  />
                  <span className="text-sm">Prolonged Delivery</span>
                </label>
                <Label className="text-xs font-medium text-slate-700 ml-2">Place:</Label>
                <RadioGroup 
                  onValueChange={(value) => handleInputChange("birthPlace", value)} 
                  value={formData.birthPlace}
                  className="flex items-center gap-4"
                >
                  <div className="flex items-center space-x-1.5">
                    <RadioGroupItem value="home" id="place-home" />
                    <Label htmlFor="place-home" className="text-sm font-normal">Home</Label>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <RadioGroupItem value="hospital" id="place-hospital" />
                    <Label htmlFor="place-hospital" className="text-sm font-normal">Hospital</Label>
                  </div>
                </RadioGroup>
              </div>
            </div>

            {/* General Examination & Screening */}
            <div className="grid grid-cols-2 gap-6">
              {/* General Examination */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">General Examination</h3>
                
                {/* Vital Data */}
                <div>
                  <Label className="text-xs font-medium text-slate-700 mb-2 block">Vital Data</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {/* Column 1: HR + Temp */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-600 whitespace-nowrap">HR:</Label>
                        <Input 
                          value={formData.vitalHR}
                          onChange={(e) => handleInputChange("vitalHR", e.target.value)}
                          className="h-7 text-sm flex-1"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-600 whitespace-nowrap">Temp:</Label>
                        <Input 
                          value={formData.vitalTemp}
                          onChange={(e) => handleInputChange("vitalTemp", e.target.value)}
                          className="h-7 text-sm flex-1"
                        />
                      </div>
                    </div>
                    
                    {/* Column 2: RR + CRT */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-600 whitespace-nowrap">RR:</Label>
                        <Input 
                          value={formData.vitalRR}
                          onChange={(e) => handleInputChange("vitalRR", e.target.value)}
                          className="h-7 text-sm flex-1"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-600 whitespace-nowrap">CRT:</Label>
                        <Input 
                          value={formData.vitalCRT}
                          onChange={(e) => handleInputChange("vitalCRT", e.target.value)}
                          className="h-7 text-sm flex-1"
                        />
                      </div>
                    </div>
                    
                    {/* Column 3: BP + RBS */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-600 whitespace-nowrap">BP:</Label>
                        <div className="flex items-center gap-2 flex-1">
                          <Input
                            value={formData.vitalBPSystolic}
                            onChange={(e) => handleInputChange("vitalBPSystolic", e.target.value)}
                            inputMode="numeric"
                            type="tel"
                            maxLength={3}
                            placeholder="SYS"
                            className="h-7 text-sm w-20 rounded-md border border-slate-300 bg-white px-2 text-slate-900"
                          />
                          <span className="text-xs text-slate-600">/</span>
                          <Input
                            value={formData.vitalBPDiastolic}
                            onChange={(e) => handleInputChange("vitalBPDiastolic", e.target.value)}
                            inputMode="numeric"
                            type="tel"
                            maxLength={3}
                            placeholder="DIA"
                            className="h-7 text-sm w-20 rounded-md border border-slate-300 bg-white px-2 text-slate-900"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-600 whitespace-nowrap">RBS:</Label>
                        <Input 
                          value={formData.vitalRBS}
                          onChange={(e) => handleInputChange("vitalRBS", e.target.value)}
                          inputMode="numeric"
                          type="tel"
                          className="h-7 text-sm flex-1"
                        />
                      </div>
                    </div>
                    
                    {/* Column 4: SpO2 + Hb */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-600 whitespace-nowrap">SpO2:</Label>
                        <Input 
                          value={formData.spo2}
                          onChange={(e) => handleInputChange("spo2", e.target.value)}
                          className="h-7 text-sm flex-1"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-600 whitespace-nowrap">Hb:</Label>
                        <Input 
                          value={formData.vitalHb}
                          onChange={(e) => handleInputChange("vitalHb", e.target.value)}
                          className="h-7 text-sm flex-1"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Complexions */}
                <div>
                  <Label className="text-xs font-medium text-slate-700 mb-2 block">Complexions</Label>
                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <Checkbox 
                        checked={formData.pallor}
                        onCheckedChange={(checked) => handleCheckboxChange("pallor", checked as boolean)}
                      />
                      <span className="text-sm">Pallor</span>
                    </label>
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <Checkbox 
                        checked={formData.jaundice}
                        onCheckedChange={(checked) => handleCheckboxChange("jaundice", checked as boolean)}
                      />
                      <span className="text-sm">Jaundice</span>
                    </label>
                    <Label className="text-xs font-medium text-slate-700 ml-2">Cyanosis:</Label>
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <Checkbox 
                        checked={formData.cyanosisCentral}
                        onCheckedChange={(checked) => handleCheckboxChange("cyanosisCentral", checked as boolean)}
                      />
                      <span className="text-sm">Central</span>
                    </label>
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <Checkbox 
                        checked={formData.cyanosisPeripheral}
                        onCheckedChange={(checked) => handleCheckboxChange("cyanosisPeripheral", checked as boolean)}
                      />
                      <span className="text-sm">Peripheral</span>
                    </label>
                  </div>
                </div>

                {/* Anthropometry */}
                <div>
                  <Label className="text-xs font-medium text-slate-700 mb-2 block">Anthropometry</Label>
                  <div className="grid grid-cols-3 gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-slate-600 whitespace-nowrap">Weight:</Label>
                      <Input 
                        value={formData.weight}
                        onChange={(e) => handleInputChange("weight", e.target.value)}
                        className="h-7 text-sm flex-1"
                      />
                      <span className="text-xs text-slate-600">kg</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-slate-600 whitespace-nowrap">Height:</Label>
                      <Input 
                        value={formData.height}
                        onChange={(e) => handleInputChange("height", e.target.value)}
                        className="h-7 text-sm flex-1"
                      />
                      <span className="text-xs text-slate-600">cm</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-slate-600 whitespace-nowrap">OFC:</Label>
                      <Input 
                        value={formData.ofc}
                        onChange={(e) => handleInputChange("ofc", e.target.value)}
                        className="h-7 text-sm flex-1"
                      />
                      <span className="text-xs text-slate-600">cm</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-slate-600 whitespace-nowrap">Weight for Age:</Label>
                      <Input 
                        value={formData.weightForAge}
                        onChange={(e) => handleInputChange("weightForAge", e.target.value)}
                        className="h-7 text-sm w-16"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-slate-600 whitespace-nowrap">Height for Age:</Label>
                      <Input 
                        value={formData.heightForAge}
                        onChange={(e) => handleInputChange("heightForAge", e.target.value)}
                        className="h-7 text-sm w-16"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-xs text-slate-600 whitespace-nowrap">Weight for Height:</Label>
                      <Input 
                        value={formData.weightForHeight}
                        onChange={(e) => handleInputChange("weightForHeight", e.target.value)}
                        className="h-7 text-sm w-16"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center space-x-2 cursor-pointer">
                        <Checkbox 
                          checked={formData.deformity}
                          onCheckedChange={(checked) => handleCheckboxChange("deformity", checked as boolean)}
                        />
                        <span className="text-sm font-medium">Deformity</span>
                      </label>
                    </div>
                    {formData.deformity && (
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-600 whitespace-nowrap">Details:</Label>
                        <Input
                          value={formData.deformityDetails}
                          onChange={(e) => handleInputChange("deformityDetails", e.target.value)}
                          className="h-7 text-sm flex-1"
                          placeholder="Describe deformity..."
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Screening */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Screening</h3>
                
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Label className="text-xs font-medium text-slate-700">( ) Rickets screening (6m – 5y)</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-slate-600 whitespace-nowrap">Result:</Label>
                    <Input 
                      value={formData.ricketsScreeningResult}
                      onChange={(e) => handleInputChange("ricketsScreeningResult", e.target.value)}
                      className="h-8 text-sm flex-1"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Label className="text-xs font-medium text-slate-700">( ) parasites screening</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-slate-600 whitespace-nowrap">Result:</Label>
                    <Input 
                      value={formData.parasitesScreeningResult}
                      onChange={(e) => handleInputChange("parasitesScreeningResult", e.target.value)}
                      className="h-8 text-sm flex-1"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Horizontal Divider */}
            <div className="border-b border-slate-300"></div>

            {/* Local Examination */}
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Local Examination</h3>
              
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Label className="text-xs font-medium text-slate-700 w-40">General:</Label>
                  <Input
                    value={formData.generalExamination}
                    onChange={(e) => handleInputChange("generalExamination", e.target.value)}
                    className="h-8 text-sm flex-1"
                    placeholder="General examination findings..."
                  />
                </div>
                <div className="flex items-center gap-3">
                  <Label className="text-xs font-medium text-slate-700 w-40">Cardiac Examination:</Label>
                  <Input
                    value={formData.cardiacExamination}
                    onChange={(e) => handleInputChange("cardiacExamination", e.target.value)}
                    className="h-8 text-sm flex-1"
                    placeholder="Cardiac findings..."
                  />
                </div>
                <div className="flex items-center gap-3">
                  <Label className="text-xs font-medium text-slate-700 w-40">Chest Examination:</Label>
                  <Input
                    value={formData.chestExamination}
                    onChange={(e) => handleInputChange("chestExamination", e.target.value)}
                    className="h-8 text-sm flex-1"
                    placeholder="Chest findings..."
                  />
                </div>
                <div className="flex items-center gap-3">
                  <Label className="text-xs font-medium text-slate-700 w-40">Abdominal Examination:</Label>
                  <Input
                    value={formData.abdominalExamination}
                    onChange={(e) => handleInputChange("abdominalExamination", e.target.value)}
                    className="h-8 text-sm flex-1"
                    placeholder="Abdominal findings..."
                  />
                </div>
                <div className="flex items-center gap-3">
                  <Label className="text-xs font-medium text-slate-700 w-40">Tonsils Examination:</Label>
                  <Input
                    value={formData.tonsilsExamination}
                    onChange={(e) => handleInputChange("tonsilsExamination", e.target.value)}
                    className="h-8 text-sm flex-1"
                    placeholder="Tonsils findings..."
                  />
                </div>
              </div>
            </div>

            {/* Referral to other clinics */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Referral or Convoy Clinics</h3>
              <div className="grid grid-cols-5 gap-3">
                {[
                  { key: "referralENT", label: "ENT" },
                  { key: "referralCardio", label: "Cardio" },
                  { key: "referralOphthalmology", label: "Ophthalmology" },
                  { key: "referralDerma", label: "Derma" },
                  { key: "referralDental", label: "Dental" },
                  { key: "referralSurgery", label: "Surgery" },
                  { key: "referralGyn", label: "Gyn" },
                  { key: "referralPharmacy", label: "Pharmacy" },
                  { key: "referralGoHome", label: "Go Home!" },
                  { key: "referralOther", label: "Other" }
                ].map(item => (
                  <label key={item.key} className="flex items-center space-x-1.5 cursor-pointer">
                    <Checkbox 
                      checked={formData[item.key as keyof PediatricFormData] as boolean}
                      onCheckedChange={(checked) => handleCheckboxChange(item.key as keyof PediatricFormData, checked as boolean)}
                    />
                    <span className="text-sm">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

          </div>
        </div>

        {/* Footer Actions */}
        <DrawerFooter className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3 flex-shrink-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-green-600 hover:bg-green-700">
            Save Pediatric Patient
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}