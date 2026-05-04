import React, { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { getDefaultAdultFormData } from "./adultPatientFormMapper";
import { adultPatientFormSchema, type AdultPatientFormData } from "../lib/adultPatientFormSchema";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetchJson } from "../lib/api";
import { queryKeys, useAdultComplaintsQuery } from "../lib/queries";
import { DEFAULT_ADULT_COMPLAINTS } from "../constants/commonFormDefaults";
import { useDismissOnPointerOutside } from "../hooks/useDismissOnPointerOutside";
import { useFormTelemetry } from "../lib/formTelemetry";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { Checkbox } from "@ui/checkbox";
import { X, Users } from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@ui/drawer";
import { RadioGroup, RadioGroupItem } from "@ui/radio-group";
import { toast } from "sonner";
import { collectFormErrorMessages, formatValidationMessages } from "../lib/userFacingError";

export type FormData = AdultPatientFormData;

interface AddAdultPatientFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: FormData) => void;
  initialData?: Partial<FormData>;
  isSubmitting?: boolean;
}

export function AddAdultPatientForm({ open, onOpenChange, onSubmit, initialData, isSubmitting = false }: AddAdultPatientFormProps) {
  const queryClient = useQueryClient();
  const { markSubmitted } = useFormTelemetry("add-adult-patient", "Add / Edit Adult Patient", open);
  const complaintsQuery = useAdultComplaintsQuery();
  const adultComplaints = complaintsQuery.data ?? DEFAULT_ADULT_COMPLAINTS;

  const saveNewComplaintMutation = useMutation({
    mutationFn: (complaint: string) =>
      apiFetchJson<{ data: string }>("/api/v1/common/complaints/adult", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ complaint }),
      }),
    onMutate: async (complaint) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.common.adultComplaints });
      const prev = queryClient.getQueryData<string[]>(queryKeys.common.adultComplaints);
      queryClient.setQueryData(queryKeys.common.adultComplaints, (old: string[] | undefined) => {
        const base = old ?? DEFAULT_ADULT_COMPLAINTS;
        if (base.some((c) => c.toLowerCase() === complaint.toLowerCase())) return base;
        return [...base, complaint];
      });
      return { prev };
    },
    onError: (_e, _c, ctx) => {
      if (ctx?.prev !== undefined) {
        queryClient.setQueryData(queryKeys.common.adultComplaints, ctx.prev);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.common.adultComplaints });
    },
  });
  const {
    register,
    handleSubmit: rhfSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(adultPatientFormSchema),
    mode: "onChange",
    reValidateMode: "onChange",
    defaultValues: getDefaultAdultFormData() as any,
  });

  const formData = watch();

  useEffect(() => {
    if (!open) return;
    previousClinicReferralsRef.current = null;
    const base = getDefaultAdultFormData() as FormData;
    if (initialData && Object.keys(initialData).length > 0) {
      reset({ ...base, ...initialData });
    } else {
      reset(base);
    }
  }, [open, initialData, reset]);

  const weightW = watch("weight");
  const heightW = watch("height");
  useEffect(() => {
    if (weightW && heightW) {
      const weightKg = parseFloat(weightW);
      const heightCm = parseFloat(heightW);
      if (weightKg > 0 && heightCm > 0) {
        const heightM = heightCm / 100;
        setValue("bmi", (weightKg / (heightM * heightM)).toFixed(1));
      }
    }
  }, [weightW, heightW, setValue]);

  const [complaintSearch, setComplaintSearch] = useState("");
  const [showComplaintDropdown, setShowComplaintDropdown] = useState(false);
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
    }
  }, [open]);

  const clinicReferralKeys = [
    "referralIM",
    "referralCardio",
    "referralSurgery",
    "referralOphth",
    "referralObsGyn",
    "referralENT",
    "referralDerma",
    "referralOrtho",
    "referralDental",
  ] as const;
  const previousClinicReferralsRef = useRef<Partial<Record<(typeof clinicReferralKeys)[number], boolean>> | null>(null);

  const handleCheckboxChange = (field: string, checked: boolean) => {
    // Referral mutual exclusivity: either clinics OR Go Home, not both.
    // If Go Home gets unchecked, restore previous clinic selections.
    if (field === "referralGoHome") {
      setValue("referralGoHome", checked, { shouldValidate: true, shouldDirty: true });
      if (checked) {
        previousClinicReferralsRef.current = Object.fromEntries(
          clinicReferralKeys.map((key) => [key, Boolean(watch(key))]),
        ) as Partial<Record<(typeof clinicReferralKeys)[number], boolean>>;
        clinicReferralKeys.forEach((clinicKey) => {
          setValue(clinicKey as any, false, { shouldValidate: true, shouldDirty: true });
        });
      } else if (previousClinicReferralsRef.current) {
        clinicReferralKeys.forEach((clinicKey) => {
          setValue(clinicKey as any, Boolean(previousClinicReferralsRef.current?.[clinicKey]), {
            shouldValidate: true,
            shouldDirty: true,
          });
        });
      }
      return;
    }

    setValue(field as any, checked, { shouldValidate: true, shouldDirty: true });
    if (clinicReferralKeys.includes(field as any) && checked) {
      setValue("referralGoHome", false, { shouldValidate: true, shouldDirty: true });
    }
    
    if (field === "surgicalOperation" && !checked) {
      setValue("surgicalOperationDetails", "", { shouldValidate: true, shouldDirty: true });
    }
  };

  const handleArrayCheckboxChange = (field: string, value: string, checked: boolean) => {
    const currentArray = watch(field);
    if (checked) {
      setValue(field as any, [...(Array.isArray(currentArray) ? currentArray : []), value], { shouldValidate: true });
    } else {
      setValue(
        field as any,
        (Array.isArray(currentArray) ? currentArray : []).filter((item: string) => item !== value),
        { shouldValidate: true },
      );
    }
  };

  const submitForm = rhfSubmit(
    (data) => {
      markSubmitted();
      onSubmit(data as FormData);
    },
    (submitErrors) => {
      const msgs = collectFormErrorMessages(submitErrors as Record<string, unknown>);
      const payload = formatValidationMessages(msgs);
      toast.error(payload.title, { description: payload.description });
    },
  );

  const fieldError = (name: string) =>
    (errors as Record<string, any>)[name] ? "border-red-500 focus-visible:ring-red-500" : "";

  const addComplaint = (complaint: string) => {
    const normalizedComplaint = complaint.trim();
    if (!normalizedComplaint) return;
    const list = watch("complaints") as string[];
    const alreadySelected = list.some(
      (item: string) => item.toLowerCase() === normalizedComplaint.toLowerCase(),
    );
    if (!alreadySelected) {
      setValue("complaints" as any, [...list, normalizedComplaint], { shouldValidate: true });
      const existsInDefaults = adultComplaints.some(
        (item) => item.toLowerCase() === normalizedComplaint.toLowerCase(),
      );
      if (!existsInDefaults) {
        saveNewComplaintMutation.mutate(normalizedComplaint);
      }
    }
    setComplaintSearch("");
    setShowComplaintDropdown(false);
  };

  const removeComplaint = (complaint: string) => {
    setValue(
      "complaints" as any,
      (watch("complaints") as string[]).filter((c: string) => c !== complaint),
      { shouldValidate: true },
    );
  };

  const filteredComplaints = adultComplaints.filter(
    (c: string) =>
      c.toLowerCase().includes(complaintSearch.toLowerCase()) &&
      !(formData as Record<string, any>).complaints.includes(c),
  );
  const normalizedComplaintSearch = complaintSearch.trim();
  const exactMatchedComplaint = adultComplaints.find(
    (c: string) => c.toLowerCase() === normalizedComplaintSearch.toLowerCase(),
  );
  const complaintAlreadySelected = (formData as Record<string, any>).complaints.some(
    (c: string) => c.toLowerCase() === normalizedComplaintSearch.toLowerCase(),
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

  const showMaritalFields = ["Married", "Divorced", "Widowed"].includes(formData.maritalStatus);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent fullscreen className="p-0 gap-0 bg-white">
        <DrawerHeader className="px-6 py-4 border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-green-600 rounded-lg flex items-center justify-center flex-shrink-0">
                <Users className="w-5 h-5 text-white" />
              </div>
              <div>
                <DrawerTitle className="text-xl font-semibold text-slate-900">
                  Bedaya Medical Caravan - Adult Sheet
                </DrawerTitle>
                <DrawerDescription className="text-sm text-slate-500 mt-1">
                  Complete patient registration form
                </DrawerDescription>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)}>
              <X className="w-5 h-5" />
            </Button>
          </div>
        </DrawerHeader>

        {/* Form Content - Scrollable */}
        <div className="flex-1 overflow-y-auto">
          <form id="adult-patient-form" onSubmit={submitForm} className="mx-auto w-full max-w-7xl p-6">
            <div className="bg-white rounded-lg border border-slate-200 p-6 space-y-6">
              
              {/* Top Header Row */}
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label className="text-xs font-medium text-slate-700 mb-1.5 block">
                    House number <span className="text-red-600">*</span>
                  </Label>
                  <Input
                    {...register("houseNumber")}
                    className={`h-9 text-sm ${fieldError("houseNumber")}`}
                    autoComplete="off"
                  />
                  {(errors as Record<string, any>).houseNumber?.message && (
                    <p className="text-xs text-red-600 mt-1">{(errors as Record<string, any>).houseNumber.message}</p>
                  )}
                </div>
                <div>
                  <Label className="text-xs font-medium text-slate-700 mb-1.5 block">
                    Code <span className="text-red-600">*</span>
                  </Label>
                  <Input
                    {...register("code", {
                      onChange: (event) => {
                        event.target.value = String(event.target.value ?? "").replace(/\D/g, "");
                      },
                    })}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    className={`h-9 text-sm ${fieldError("code")}`}
                    autoComplete="off"
                  />
                  {(errors as Record<string, any>).code?.message && (
                    <p className="text-xs text-red-600 mt-1">{(errors as Record<string, any>).code.message}</p>
                  )}
                </div>
                <div>
                  <Label className="text-xs font-medium text-slate-700 mb-1.5 block">POV</Label>
                  <div className="flex items-center h-9">
                    <label className="flex items-center space-x-1.5 cursor-pointer">
                      <Checkbox
                        checked={watch("pov")}
                        onCheckedChange={(checked) =>
                          setValue("pov", checked === true, { shouldValidate: true })
                        }
                      />
                      <span className="text-sm">POV Patient</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="h-px bg-slate-200"></div>

              {/* Patient's Basic Information */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Patient Information</h3>
                
                <div className="grid grid-cols-12 gap-4">
                  <div className="col-span-5">
                    <Label className="text-xs font-medium text-slate-700 mb-1.5 block">
                      Patient&apos;s name <span className="text-red-600">*</span>
                    </Label>
                    <Input
                      {...register("patientName")}
                      className={`h-9 text-sm ${fieldError("patientName")}`}
                      placeholder="Full name"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label className="text-xs font-medium text-slate-700 mb-1.5 block">
                      Sex <span className="text-red-600">*</span>
                    </Label>
                    <div
                      className={`flex items-center space-x-4 h-9 rounded-md px-1 ${errors.sex ? "ring-2 ring-red-500 ring-offset-1" : ""}`}
                    >
                      <label className="flex items-center space-x-1.5 cursor-pointer">
                        <Checkbox
                          checked={watch("sex") === "M"}
                          onCheckedChange={(checked) =>
                            setValue("sex", checked ? "M" : "", { shouldValidate: true })
                          }
                        />
                        <span className="text-sm">Male</span>
                      </label>
                      <label className="flex items-center space-x-1.5 cursor-pointer">
                        <Checkbox
                          checked={watch("sex") === "F"}
                          onCheckedChange={(checked) =>
                            setValue("sex", checked ? "F" : "", { shouldValidate: true })
                          }
                        />
                        <span className="text-sm">Female</span>
                      </label>
                    </div>
                  </div>
                  <div className="col-span-2">
                    <Label className="text-xs font-medium text-slate-700 mb-1.5 block">Age</Label>
                    <Input
                      type="number"
                      {...register("age")}
                      className="h-9 text-sm"
                      placeholder="Years"
                    />
                  </div>
                  <div className="col-span-3">
                    <Label className="text-xs font-medium text-slate-700 mb-1.5 block">Occupation</Label>
                    <Input {...register("occupation")} className="h-9 text-sm" />
                  </div>
                </div>

                {/* Mobile Number and Marital Status */}
                <div className="grid grid-cols-12 gap-4">
                  <div className="col-span-4">
                    <Label className="text-xs font-medium text-slate-700 mb-1.5 block">
                      Mobile number <span className="text-red-600">*</span>
                    </Label>
                    <Input
                      {...register("mobileNumber", {
                        onChange: (event) => {
                          event.target.value = String(event.target.value ?? "")
                            .replace(/\D/g, "")
                            .slice(0, 11);
                        },
                      })}
                      type="tel"
                      inputMode="numeric"
                      maxLength={11}
                      className={`h-9 text-sm ${fieldError("mobileNumber")}`}
                      placeholder="11 digits"
                      autoComplete="tel"
                    />
                    {(errors as Record<string, any>).mobileNumber?.message && (
                      <p className="text-xs text-red-600 mt-1">{(errors as Record<string, any>).mobileNumber.message}</p>
                    )}
                  </div>
                  <div className="col-span-8">
                    <Label className="text-xs font-medium text-slate-700 mb-1.5 block">Marital Status</Label>
                    <div className="flex items-center space-x-4 h-9">
                      {["Single", "Married", "Divorced", "Widowed"].map(status => (
                        <label key={status} className="flex items-center space-x-1.5 cursor-pointer">
                          <Checkbox
                            checked={watch("maritalStatus") === status}
                            onCheckedChange={(checked) =>
                              setValue("maritalStatus", checked ? status : "", { shouldValidate: true })
                            }
                          />
                          <span className="text-sm">{status}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* If Married, Divorced, or Widowed */}
                {showMaritalFields && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-xs font-medium text-slate-700 mb-1.5 block">If Married, Children Number</Label>
                      <Input
                        type="number"
                        {...register("ifMarriedChildren")}
                        className="h-9 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs font-medium text-slate-700 mb-1.5 block">Age of Youngest</Label>
                      <Input
                        type="number"
                        {...register("ageOfYoungest")}
                        className="h-9 text-sm"
                      />
                    </div>
                  </div>
                )}

                {/* Education Level */}
                <div>
                  <Label className="text-xs font-medium text-slate-700 mb-3 block">Education Level</Label>
                  <RadioGroup
                    value={watch("educationLevel")}
                    onValueChange={(value) => setValue("educationLevel", value, { shouldValidate: true })}
                    className="flex flex-row flex-wrap gap-4"
                  >
                    {["Illiterate", "Read and Write", "Primary", "Preparatory", "Secondary", "University", "Postgraduate"].map(level => (
                      <div key={level} className="flex items-center space-x-2">
                        <RadioGroupItem value={level} id={level} />
                        <Label htmlFor={level} className="text-sm cursor-pointer">{level}</Label>
                      </div>
                    ))}
                  </RadioGroup>
                </div>
              </div>

              <div className="h-px bg-slate-200"></div>

              {/* Habits of Medical Importance */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Habits of Medical Importance</h3>
                
                <div className="space-y-3">
                  {/* Smoking Status */}
                  <div>
                    <Label className="text-sm font-medium text-slate-700 mb-2 block">Smoking</Label>
                    <div className="flex items-center space-x-4">
                      {["No", "Yes", "Former"].map((status) => (
                        <label key={status} className="flex items-center space-x-1.5 cursor-pointer">
                          <Checkbox
                            checked={watch("smoking") === status}
                            onCheckedChange={(checked) =>
                              setValue("smoking", checked ? status : "", { shouldValidate: true })
                            }
                          />
                          <span className="text-sm">{status}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Smoking Details */}
                  {formData.smoking && formData.smoking !== "No" && (
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <Label className="text-xs font-medium text-slate-700 mb-1 block">Rate</Label>
                        <Input
                          {...register("smokingRate")}
                          className="h-9 text-sm w-full"
                          placeholder="/day"
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-medium text-slate-700 mb-1 block">Type</Label>
                        <Input
                          {...register("smokingType")}
                          className="h-9 text-sm w-full"
                          placeholder="e.g., Cigarettes"
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-medium text-slate-700 mb-1 block">Other</Label>
                        <Input
                          {...register("smokingOther")}
                          className="h-9 text-sm w-full"
                          placeholder="Additional details..."
                        />
                      </div>
                    </div>
                  )}
                  
                  {/* Smoking Cessation */}
                  <div>
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <Checkbox
                        checked={watch("smokingCessation") === "Yes"}
                        onCheckedChange={(checked) =>
                          setValue("smokingCessation", checked ? "Yes" : "No", { shouldValidate: true })
                        }
                      />
                      <span className="text-sm font-medium text-slate-700">Smoking Cessation</span>
                    </label>
                    {formData.smokingCessation === "Yes" && (
                      <div className="grid grid-cols-2 gap-4 mt-2 ml-6">
                        <div>
                          <Label className="text-xs font-medium text-slate-700 mb-1 block">Details</Label>
                          <Input
                            {...register("smokingIfYes")}
                            className="h-9 text-sm w-full"
                            placeholder="Cessation method/details..."
                          />
                        </div>
                        <div>
                          <Label className="text-xs font-medium text-slate-700 mb-1 block">Duration (years)</Label>
                          <Input
                            {...register("smokingDuration")}
                            className="h-9 text-sm w-full"
                            placeholder="Years quit"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Menstruation, Contraception - Only show for Female */}
              {formData.sex === "F" && (
                <>
                  <div className="h-px bg-slate-200"></div>
                  
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-slate-900">Female-Specific Information</h3>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-xs font-medium text-slate-700 mb-2 block">Menstruation</Label>
                        <div className="flex items-center space-x-4">
                          {["Regular", "Irregular", "Menopause"].map(type => (
                            <label key={type} className="flex items-center space-x-1.5 cursor-pointer">
                              <Checkbox
                                checked={watch("menstruation") === type}
                                onCheckedChange={(checked) =>
                                  setValue("menstruation", checked ? type : "", { shouldValidate: true })
                                }
                              />
                              <span className="text-sm">{type}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center space-x-4">
                        <div className="flex-1">
                          <Label className="text-xs font-medium text-slate-700 mb-1.5 block">Gravida Number</Label>
                          <Input
                            type="number"
                            {...register("gravidaNumber")}
                            className="h-9 text-sm"
                          />
                        </div>
                        <div className="flex-1">
                          <Label className="text-xs font-medium text-slate-700 mb-1.5 block">Abortion Number</Label>
                          <Input
                            type="number"
                            {...register("abortionNumber")}
                            className="h-9 text-sm"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Contraception */}
                    <div>
                      <div className="flex items-center flex-wrap gap-3">
                        <Label className="text-xs font-medium text-slate-700">Contraception:</Label>
                        <label className="flex items-center space-x-1.5 cursor-pointer">
                          <Checkbox
                            checked={watch("contraception") === "Yes"}
                            onCheckedChange={(checked) =>
                              setValue("contraception", checked ? "Yes" : "", { shouldValidate: true })
                            }
                          />
                          <span className="text-sm">Yes</span>
                        </label>
                        <label className="flex items-center space-x-1.5 cursor-pointer">
                          <Checkbox
                            checked={watch("contraception") === "No"}
                            onCheckedChange={(checked) =>
                              setValue("contraception", checked ? "No" : "", { shouldValidate: true })
                            }
                          />
                          <span className="text-sm">No</span>
                        </label>
                        {formData.contraception === "Yes" && (
                          <>
                            <Label className="text-xs font-medium text-slate-700 ml-4">Method:</Label>
                            {["IUD", "Implant", "COC"].map(method => (
                              <label key={method} className="flex items-center space-x-1.5 cursor-pointer">
                                <Checkbox 
                                  checked={formData.contraceptionMethod.includes(method)}
                                  onCheckedChange={(checked) => handleArrayCheckboxChange("contraceptionMethod", method, checked as boolean)}
                                />
                                <span className="text-sm">{method}</span>
                              </label>
                            ))}
                            <Label className="text-xs font-medium text-slate-700">Other:</Label>
                            <Input {...register("contraceptionOther")} className="h-8 text-sm flex-1" />
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="h-px bg-slate-200"></div>

              {/* Complaint Analysis - Tag System */}
              <div className="space-y-3">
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
                          Add {"\""}{normalizedComplaintSearch}{"\""}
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
                    {formData.complaints.map((complaint: string) => (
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

              <div className="h-px bg-slate-200"></div>

              {/* Past History */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Past History</h3>
                
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center flex-wrap gap-3">
                        <Label className="text-xs font-medium text-slate-700">Medical:</Label>
                        {[
                          { key: "pastHistoryDM", label: "DM" },
                          { key: "pastHistoryHTN", label: "HTN" },
                          { key: "pastHistoryHCV", label: "HCV" },
                          { key: "pastHistoryRHD", label: "RHD" }
                        ].map(item => (
                          <label key={item.key} className="flex items-center space-x-1.5 cursor-pointer">
                            <Checkbox 
                              checked={formData[item.key as keyof FormData] as boolean}
                              onCheckedChange={(checked) => handleCheckboxChange(item.key as keyof FormData, checked as boolean)}
                            />
                            <span className="text-sm">{item.label}</span>
                          </label>
                        ))}
                        <Label className="text-xs font-medium text-slate-700 ml-2">Others:</Label>
                        <Input
                          {...register("pastHistoryOthers")}
                          className="h-8 text-sm flex-1"
                          placeholder="Other medical history..."
                        />
                      </div>
                    </div>
                    
                    <div>
                      <div className="flex items-center gap-3 flex-nowrap">
                        <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">Blood Transfusion:</Label>
                        {["No", "Occasional", "Regular"].map(option => (
                          <label key={option} className="flex items-center space-x-1.5 cursor-pointer whitespace-nowrap">
                            <Checkbox
                              checked={watch("bloodTransfusion") === option}
                              onCheckedChange={(checked) =>
                                setValue("bloodTransfusion", checked ? option : "", { shouldValidate: true })
                              }
                            />
                            <span className="text-sm">{option}</span>
                          </label>
                        ))}
                        <Label className="text-xs font-medium text-slate-700 whitespace-nowrap">Duration:</Label>
                        <Input {...register("bloodTransfusionDuration")} className="h-8 text-sm w-32" />
                      </div>
                    </div>
                    
                    <div>
                      <Label className="text-xs font-medium text-slate-700 mb-2 block">Drugs for Chronic Disease</Label>
                      <div className="flex items-center flex-wrap gap-3">
                        {[
                          { key: "drugsAntiHTN", label: "Anti-HTN" },
                          { key: "drugsOralHypoglycemic", label: "Oral Hypoglycemic" },
                          { key: "drugsAntiepilep", label: "Antiepilept" },
                          { key: "drugsAntidiuretic", label: "Antidiuretic" }
                        ].map(item => (
                          <label key={item.key} className="flex items-center space-x-1.5 cursor-pointer">
                            <Checkbox 
                              checked={formData[item.key as keyof FormData] as boolean}
                              onCheckedChange={(checked) => handleCheckboxChange(item.key as keyof FormData, checked as boolean)}
                            />
                            <span className="text-sm">{item.label}</span>
                          </label>
                        ))}
                      </div>
                      <Input
                        {...register("drugsOther")}
                        className="h-9 text-sm mt-2"
                        placeholder="Other medications..."
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center space-x-2 cursor-pointer">
                          <Checkbox 
                            checked={formData.allergyYes}
                            onCheckedChange={(checked) => handleCheckboxChange("allergyYes", checked as boolean)}
                          />
                          <span className="text-sm font-medium text-slate-700">Has Allergies</span>
                        </label>
                        {formData.allergyYes && (
                          <Input
                            {...register("allergySpecify")}
                            className="h-8 text-sm flex-1"
                            placeholder="Specify allergies..."
                          />
                        )}
                      </div>
                    </div>
                    
                    <div>
                      <Label className="text-xs font-medium text-slate-700 mb-2 block">Surgical</Label>
                      <div className="flex items-center space-x-3">
                        <label className="flex items-center space-x-1.5 cursor-pointer">
                          <Checkbox 
                            checked={formData.surgicalICU}
                            onCheckedChange={(checked) => handleCheckboxChange("surgicalICU", checked as boolean)}
                          />
                          <span className="text-sm">ICU</span>
                        </label>
                        <label className="flex items-center space-x-1.5 cursor-pointer">
                          <Checkbox 
                            checked={formData.surgicalOperation}
                            onCheckedChange={(checked) => handleCheckboxChange("surgicalOperation", checked as boolean)}
                          />
                          <span className="text-sm">Operation</span>
                        </label>
                      </div>
                      {formData.surgicalOperation && (
                        <Input
                          {...register("surgicalOperationDetails")}
                          className={`h-8 text-sm mt-2 ${fieldError("surgicalOperationDetails")}`}
                          placeholder="Operation details..."
                        />
                      )}
                      {(errors as Record<string, any>).surgicalOperationDetails?.message && (
                        <p className="text-xs text-red-600 mt-1">{(errors as Record<string, any>).surgicalOperationDetails.message}</p>
                      )}
                    </div>
                  </div>
                </div>
                
                {/* Family History - Full Width Row */}
                <div>
                  <Label className="text-xs font-medium text-slate-700 mb-2 block">Family History</Label>
                  <div className="flex items-center flex-wrap gap-3">
                    {[
                      { key: "familySimilar", label: "Similar Condition" },
                      { key: "familyHTN", label: "HTN" },
                      { key: "familyDM", label: "DM" }
                    ].map(item => (
                      <label key={item.key} className="flex items-center space-x-1.5 cursor-pointer">
                        <Checkbox 
                          checked={formData[item.key as keyof FormData] as boolean}
                          onCheckedChange={(checked) => handleCheckboxChange(item.key as keyof FormData, checked as boolean)}
                        />
                        <span className="text-sm">{item.label}</span>
                      </label>
                    ))}
                    <Label className="text-xs font-medium text-slate-700 ml-2">Other:</Label>
                    <Input
                      {...register("familyOther")}
                      className="h-8 text-sm flex-1"
                      placeholder="Other family history..."
                    />
                  </div>
                </div>
              </div>

              <div className="h-px bg-slate-200"></div>

              {/* General Examination & Anthropometric */}
              <div className="grid grid-cols-2 gap-6">
                {/* General Examination */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">General Examination</h3>
                  
                  <div>
                    <Label className="text-xs font-medium text-slate-700 mb-2 block">Vital Data</Label>
                    <div className="grid grid-cols-3 gap-3">
                      {/* Column 1: BP (sys / dia boxes) */}
                      <div className="space-y-2">
                        <div>
                          <Label className="text-xs text-slate-600 mb-1 block">BP</Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              {...register("vitalBPSystolic", { valueAsNumber: true })}
                              className="h-8 text-xs w-20 min-w-0"
                              placeholder="SYS"
                            />
                            <span className="text-xs text-slate-600 shrink-0">/</span>
                            <Input
                              type="number"
                              {...register("vitalBPDiastolic", { valueAsNumber: true })}
                              className="h-8 text-xs w-20 min-w-0"
                              placeholder="DIA"
                            />
                          </div>
                        </div>
                      </div>
                      
                      {/* Column 2: HR + RBS */}
                      <div className="space-y-2">
                        <div>
                          <Label className="text-xs text-slate-600 mb-1 block">HR</Label>
                          <Input
                            type="number"
                            {...register("vitalHR", { valueAsNumber: true })}
                            className="h-8 text-xs"
                            placeholder="bpm"
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-slate-600 mb-1 block">RBS</Label>
                          <Input
                            type="number"
                            {...register("vitalRBS", { valueAsNumber: true })}
                            className="h-8 text-xs"
                            placeholder="mg/dL"
                          />
                        </div>
                      </div>
                      
                      {/* Column 3: Temp + SpO2 */}
                      <div className="space-y-2">
                        <div>
                          <Label className="text-xs text-slate-600 mb-1 block">Temp</Label>
                          <Input
                            type="number"
                            step="0.1"
                            {...register("vitalTemp", { valueAsNumber: true })}
                            className="h-8 text-xs"
                            placeholder="°C"
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-slate-600 mb-1 block">SpO2</Label>
                          <Input
                            type="number"
                            min="0"
                            max="100"
                            {...register("vitalSpo2", { valueAsNumber: true })}
                            className="h-8 text-xs"
                            placeholder="%"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div>
                    <Label className="text-xs font-medium text-slate-700 mb-2 block">Complexions</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: "cyanosisPeripheral", label: "Cyanosis Peripheral" },
                        { key: "pallor", label: "Pallor" },
                        { key: "cyanosisCentral", label: "Cyanosis Central" },
                        { key: "jaundice", label: "Jaundice" }
                      ].map(item => (
                        <label key={item.key} className="flex items-center space-x-1.5 cursor-pointer">
                          <Checkbox 
                            checked={formData[item.key as keyof FormData] as boolean}
                            onCheckedChange={(checked) => handleCheckboxChange(item.key as keyof FormData, checked as boolean)}
                          />
                          <span className="text-sm">{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Anthropometric & Screening */}
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">Anthropometric Measurements</h3>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <Label className="text-xs text-slate-600 mb-1 block">Weight (kg)</Label>
                        <Input
                          type="number"
                          {...register("weight")}
                          className="h-8 text-sm"
                          placeholder="kg"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-slate-600 mb-1 block">Height (cm)</Label>
                        <Input
                          type="number"
                          {...register("height")}
                          className="h-8 text-sm"
                          placeholder="cm"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-slate-600 mb-1 block">BMI</Label>
                        <Input
                          {...register("bmi")}
                          className="h-8 text-sm bg-slate-50"
                          placeholder="Auto"
                          readOnly
                        />
                      </div>
                    </div>
                  </div>
                  
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-2">Screening</h3>
                    <p className="text-sm text-slate-400 italic">To be decided</p>
                  </div>
                </div>
              </div>

              <div className="h-px bg-slate-200"></div>

              {/* Referral or Convoy Clinics */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">Referral or Convoy Clinics</h3>
                <div className="grid grid-cols-5 gap-3">
                  {[
                    { key: "referralIM", label: "IM" },
                    { key: "referralCardio", label: "Cardio" },
                    { key: "referralSurgery", label: "Surgery" },
                    { key: "referralOphth", label: "Ophth" },
                    { key: "referralObsGyn", label: "Obs & Gyn" },
                    { key: "referralENT", label: "ENT" },
                    { key: "referralDerma", label: "Derma" },
                    { key: "referralOrtho", label: "Ortho" },
                    { key: "referralDental", label: "Dental" },
                    { key: "referralGoHome", label: "Go Home!" }
                  ].map(item => (
                    <label key={item.key} className="flex items-center space-x-1.5 cursor-pointer">
                      <Checkbox 
                        checked={formData[item.key as keyof FormData] as boolean}
                        onCheckedChange={(checked) => handleCheckboxChange(item.key as keyof FormData, checked as boolean)}
                      />
                      <span className="text-sm">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

            </div>
          </form>
        </div>
        
        <DrawerFooter className="flex-shrink-0 border-t border-slate-200 px-6 py-4">
          <div className="mx-auto flex w-full max-w-7xl justify-end gap-3">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" form="adult-patient-form" disabled={isSubmitting} className="bg-green-600 hover:bg-green-700">
              Save Patient
            </Button>
          </div>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

export default AddAdultPatientForm;
