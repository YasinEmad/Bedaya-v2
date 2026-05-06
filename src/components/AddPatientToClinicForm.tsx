import React, { useState, useEffect, useMemo, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useDismissOnPointerOutside } from "../hooks/useDismissOnPointerOutside";
import { useFormTelemetry } from "../lib/formTelemetry";
import { toast } from "sonner";
import type { ClinicVisit, Medicine } from "../lib/types/domain";
import { saveClinicDiagnosisApi } from "../lib/clinicCatalogApi";
import { createMedicineByNameApi } from "../lib/pharmacyApi";
import {
  queryKeys,
  useAdultPatientsQuery,
  useClinicDiagnosesQuery,
  useMedicinesQuery,
  usePediatricPatientsQuery,
} from "../lib/queries";
import { PatientSelectCombobox } from "@ui/patient-select-combobox";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { Checkbox } from "@ui/checkbox";
import { X, Upload, File } from "lucide-react";
import { DEFAULT_CLINIC_DIAGNOSES } from "@shared/constants/clinicCatalogDefaults";
import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle,
} from "@ui/drawer";

export interface ClinicQueueSubmitPayload {
  patientId: string;
  patientName: string;
  selectedDiagnoses: string[];
  selectedTreatments: string[];
  /** Edit mode only: persist visit status after save. Defaults to completed when omitted. */
  visitOutcome?: "completed" | "check-again";
}

interface AddPatientToClinicFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: ClinicQueueSubmitPayload) => void;
  clinicName: string;
  clinicType: ClinicVisit["clinicType"];
  isSubmitting?: boolean;
  initialData?: Partial<ClinicQueueSubmitPayload>;
  mode?: "add" | "edit";
  allowedPatientIds?: string[];
  existingVisitByPatientId?: Map<
    string,
    {
      visitId: string;
      patientName: string;
      selectedDiagnoses: string[];
      selectedTreatments: string[];
    }
  >;
  onExistingPatientSelected?: (visitId: string) => void;
}

/** Cache shape for `useClinicDiagnosesQuery` / optimistic diagnosis updates */
type ClinicDiagnosesQueryData = { data: string[] };

/** Cache shape for `useMedicinesQuery` / optimistic medicine-by-name updates */
type PharmacyMedicinesQueryData = { success: boolean; data: Medicine[] };

export function AddPatientToClinicForm({
    open,
    onOpenChange,
    onSubmit,
    clinicName,
    clinicType,
    isSubmitting = false,
    initialData,
    mode = "add",
    allowedPatientIds,
    existingVisitByPatientId,
    onExistingPatientSelected,
}: AddPatientToClinicFormProps) {
    const queryClient = useQueryClient();
    const { markSubmitted } = useFormTelemetry(
        "add-patient-to-clinic",
        `Add Patient to ${clinicName || "Clinic"}`,
        open,
    );
    const adultQ = useAdultPatientsQuery({ page: 1, limit: 500, search: "", enabled: open });
    const pedQ = usePediatricPatientsQuery({ page: 1, limit: 500, search: "", enabled: open });
    const medicinesQuery = useMedicinesQuery({ enabled: open });
    const diagnosesQuery = useClinicDiagnosesQuery(clinicType, open);

    const saveDiagnosisMutation = useMutation({
      mutationFn: (value: string) => saveClinicDiagnosisApi(clinicType, value),
      onMutate: async (value) => {
        await queryClient.cancelQueries({ queryKey: queryKeys.clinicCatalog.diagnoses(clinicType) });
        const prev = queryClient.getQueryData<ClinicDiagnosesQueryData>(
          queryKeys.clinicCatalog.diagnoses(clinicType),
        );
        queryClient.setQueryData<ClinicDiagnosesQueryData>(
          queryKeys.clinicCatalog.diagnoses(clinicType),
          (old) => {
            const list = old?.data ?? [];
            if (list.some((x: string) => x.toLowerCase() === value.toLowerCase())) {
              return old ?? { data: list };
            }
            return { data: [...list, value].sort((a, b) => a.localeCompare(b)) };
          },
        );
        return { prev };
      },
      onError: (_e, _v, ctx) => {
        if (ctx?.prev) {
          queryClient.setQueryData(queryKeys.clinicCatalog.diagnoses(clinicType), ctx.prev);
        }
      },
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.clinicCatalog.diagnoses(clinicType) });
      },
    });

    const createMedicineByNameMutation = useMutation({
      mutationFn: (name: string) => createMedicineByNameApi({ name }),
      onMutate: async (name) => {
        await queryClient.cancelQueries({ queryKey: queryKeys.pharmacy.medicines });
        const prev = queryClient.getQueryData<PharmacyMedicinesQueryData>(queryKeys.pharmacy.medicines);
        const tempId = `temp-medicine-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        queryClient.setQueryData<PharmacyMedicinesQueryData>(queryKeys.pharmacy.medicines, (old) => {
          const data = old?.data ?? [];
          const optimistic: Medicine = {
            _id: tempId,
            name,
            barcode: "",
            kinds: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          return { success: true as const, data: [optimistic, ...data] };
        });
        return { prev, tempId };
      },
      onSuccess: (response, _name, ctx) => {
        if (!ctx?.tempId) return;
        queryClient.setQueryData<PharmacyMedicinesQueryData>(queryKeys.pharmacy.medicines, (old) => {
          if (!old?.data) return old;
          return {
            ...old,
            data: old.data.map((m: Medicine) => (m._id === ctx.tempId ? response.data : m)),
          };
        });
        void queryClient.invalidateQueries({ queryKey: queryKeys.pharmacy.medicines });
      },
      onError: (_e, _n, ctx) => {
        if (ctx?.prev) {
          queryClient.setQueryData(queryKeys.pharmacy.medicines, ctx.prev);
        }
        toast.error("Failed to create medicine");
      },
    });

    const patientOptions = useMemo(() => {
        const adultPatients = adultQ.data?.data ?? [];
        const pediatricPatients = pedQ.data?.data ?? [];
        const all = [
            ...adultPatients.map((p) => ({
                id: p._id,
                label: `${p.patientName} (${p.patientCode})`,
                name: p.patientName,
                badgeLabel: existingVisitByPatientId?.has(p._id) ? "Existing" : undefined,
            })),
            ...pediatricPatients.map((p) => ({
                id: p._id,
                label: `${p.patientName} (${p.patientCode})`,
                name: p.patientName,
                badgeLabel: existingVisitByPatientId?.has(p._id) ? "Existing" : undefined,
            })),
        ];
        if (mode === "add" && allowedPatientIds) {
            const allowed = new Set(allowedPatientIds);
            return all.filter((o) => allowed.has(o.id));
        }
        return all;
    }, [adultQ.data, pedQ.data, mode, allowedPatientIds, existingVisitByPatientId]);

    const [selectedPatientId, setSelectedPatientId] = useState("");
    const [diagnosisSearch, setDiagnosisSearch] = useState("");
    const [showDiagnosisDropdown, setShowDiagnosisDropdown] = useState(false);
    const [selectedDiagnoses, setSelectedDiagnoses] = useState<string[]>([]);

    const [treatmentSearch, setTreatmentSearch] = useState("");
    const [showTreatmentDropdown, setShowTreatmentDropdown] = useState(false);
    const [selectedTreatments, setSelectedTreatments] = useState<string[]>([]);

    // PDF upload state
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);
    const [showFollowupPdfUpload, setShowFollowupPdfUpload] = useState(false);

    const diagnosisComboRef = useRef<HTMLDivElement>(null);
    const treatmentComboRef = useRef<HTMLDivElement>(null);
    useDismissOnPointerOutside(
        showDiagnosisDropdown,
        diagnosisComboRef,
        () => setShowDiagnosisDropdown(false)
    );
    useDismissOnPointerOutside(
        showTreatmentDropdown,
        treatmentComboRef,
        () => setShowTreatmentDropdown(false)
    );

    useEffect(() => {
        if (!open) return;

        setSelectedPatientId(initialData?.patientId ?? "");
        setSelectedDiagnoses(initialData?.selectedDiagnoses ?? []);
        setSelectedTreatments(initialData?.selectedTreatments ?? []);
        setDiagnosisSearch("");
        setTreatmentSearch("");
        setShowDiagnosisDropdown(false);
        setShowTreatmentDropdown(false);
        setShowFollowupPdfUpload(false);
        setUploadedFile(null);
    }, [open, initialData]);

    const patientOptionsWithInitial = useMemo(() => {
        if (!selectedPatientId) return patientOptions;
        const hasSelected = patientOptions.some((opt) => opt.id === selectedPatientId);
        if (hasSelected) return patientOptions;
        if (!initialData?.patientName) return patientOptions;
        return [
            {
                id: selectedPatientId,
                label: `${initialData.patientName}`,
                name: initialData.patientName,
            },
            ...patientOptions,
        ];
    }, [patientOptions, selectedPatientId, initialData?.patientName]);

    const handleSubmit = (
        e?: React.FormEvent,
        visitOutcome: ClinicQueueSubmitPayload["visitOutcome"] = "completed",
    ) => {
        e?.preventDefault();
        if (!selectedPatientId) {
            toast.error("Select a patient");
            return;
        }
        if (selectedDiagnoses.length === 0 && selectedTreatments.length === 0) {
            toast.error("Add at least one diagnosis or one treatment plan");
            return;
        }
        const opt = patientOptionsWithInitial.find((o) => o.id === selectedPatientId);
        markSubmitted();
        onSubmit({
            patientId: selectedPatientId,
            patientName: opt?.name ?? initialData?.patientName ?? "",
            selectedDiagnoses,
            selectedTreatments,
            ...(mode === "edit" ? { visitOutcome } : {}),
        });
    };

    const hasUnsavedChanges = useMemo(() => {
        if (mode !== "edit") return false;
        const initialDiagnoses = initialData?.selectedDiagnoses ?? [];
        const initialTreatments = initialData?.selectedTreatments ?? [];
        const sameSet = (a: string[], b: string[]) => {
            if (a.length !== b.length) return false;
            const setA = new Set(a);
            return b.every((item) => setA.has(item));
        };
        return !(
            sameSet(initialDiagnoses, selectedDiagnoses) &&
            sameSet(initialTreatments, selectedTreatments)
        );
    }, [
        mode,
        initialData?.selectedDiagnoses,
        initialData?.selectedTreatments,
        selectedDiagnoses,
        selectedTreatments,
    ]);

    const catalogDiagnoses = diagnosesQuery.data?.data ?? [];
    const availableDiagnoses =
        catalogDiagnoses.length > 0 ? catalogDiagnoses : DEFAULT_CLINIC_DIAGNOSES;
    const availableTreatments = useMemo(() => {
        const medicines = medicinesQuery.data?.data ?? [];
        const names = medicines
            .map((medicine) => String(medicine.name || "").trim())
            .filter(Boolean);
        return Array.from(new Set(names)).sort((a, b) => a.localeCompare(b));
    }, [medicinesQuery.data]);

    const addDiagnosis = (diagnosis: string) => {
        if (!selectedDiagnoses.some((item) => item.toLowerCase() === diagnosis.toLowerCase())) {
            setSelectedDiagnoses(prev => [...prev, diagnosis]);
        }
        setDiagnosisSearch("");
        setShowDiagnosisDropdown(false);
    };

    const removeDiagnosis = (diagnosis: string) => {
        setSelectedDiagnoses(prev => prev.filter(d => d !== diagnosis));
    };

    const addTreatment = (treatment: string) => {
        if (!selectedTreatments.some((item) => item.toLowerCase() === treatment.toLowerCase())) {
            setSelectedTreatments(prev => [...prev, treatment]);
        }
        setTreatmentSearch("");
        setShowTreatmentDropdown(false);
    };

    const removeTreatment = (treatment: string) => {
        setSelectedTreatments(prev => prev.filter(t => t !== treatment));
    };

    const normalizedDiagnosisSearch = diagnosisSearch.trim();
    const exactMatchedDiagnosis = availableDiagnoses.find(
        (d) => d.toLowerCase() === normalizedDiagnosisSearch.toLowerCase(),
    );
    const diagnosisAlreadySelected = selectedDiagnoses.some(
        (d) => d.toLowerCase() === normalizedDiagnosisSearch.toLowerCase(),
    );
    const canAddCustomDiagnosis =
        normalizedDiagnosisSearch.length > 0 &&
        !exactMatchedDiagnosis &&
        !diagnosisAlreadySelected;

    const normalizedTreatmentSearch = treatmentSearch.trim();
    const exactMatchedTreatment = availableTreatments.find(
        (t) => t.toLowerCase() === normalizedTreatmentSearch.toLowerCase(),
    );
    const treatmentAlreadySelected = selectedTreatments.some(
        (t) => t.toLowerCase() === normalizedTreatmentSearch.toLowerCase(),
    );

    const filteredDiagnoses = availableDiagnoses.filter(d =>
        d.toLowerCase().includes(diagnosisSearch.toLowerCase()) &&
        !selectedDiagnoses.some((item) => item.toLowerCase() === d.toLowerCase())
    );

    const filteredTreatments = availableTreatments.filter(t =>
        t.toLowerCase().includes(treatmentSearch.toLowerCase()) &&
        !selectedTreatments.some((item) => item.toLowerCase() === t.toLowerCase())
    );

    const persistAndAddDiagnosis = (value: string) => {
        const normalized = value.trim();
        if (!normalized) return;
        addDiagnosis(normalized);
        saveDiagnosisMutation.mutate(normalized, {
            onError: () => {
                toast.error("Failed to save diagnosis");
            },
        });
    };

    const persistAndAddTreatment = (value: string) => {
        const normalized = value.trim();
        if (!normalized) return;
        addTreatment(normalized);
        createMedicineByNameMutation.mutate(normalized);
    };

    const canAddCustomTreatment =
        normalizedTreatmentSearch.length > 0 &&
        !exactMatchedTreatment &&
        !treatmentAlreadySelected;

    const handleDiagnosisInputConfirm = () => {
        if (!normalizedDiagnosisSearch) return;
        if (exactMatchedDiagnosis && !diagnosisAlreadySelected) {
            addDiagnosis(exactMatchedDiagnosis);
            return;
        }
        if (canAddCustomDiagnosis) {
            persistAndAddDiagnosis(normalizedDiagnosisSearch);
        }
    };

    const handleTreatmentInputConfirm = () => {
        if (!normalizedTreatmentSearch) return;
        if (exactMatchedTreatment && !treatmentAlreadySelected) {
            addTreatment(exactMatchedTreatment);
            return;
        }
        if (canAddCustomTreatment) {
            persistAndAddTreatment(normalizedTreatmentSearch);
        }
    };

    return (
        <Drawer open={open} onOpenChange={onOpenChange}>
            <DrawerContent fullscreen className="bg-white p-0 gap-0">
                <DrawerHeader className="px-6 py-4 border-b border-slate-200 flex-shrink-0">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
                            </div>
                            <div>
                                <DrawerTitle className="font-semibold text-base text-slate-900">
                                    {mode === "edit" ? `Edit Visit in ${clinicName}` : `Add Patient to ${clinicName}`}
                                </DrawerTitle>
                                <DrawerDescription className="text-xs text-slate-500">
                                    {mode === "edit" ? "Update diagnosis and treatment details" : "Search and assign patient to clinic queue"}
                                </DrawerDescription>
                            </div>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)}>
                            <X className="w-5 h-5" />
                        </Button>
                    </div>
                </DrawerHeader>
                {/* Form Content - Scrollable */}
                <div className="flex-1 overflow-y-auto p-6">
                    <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-6">
                        <div>
                            <Label className="text-sm font-medium text-slate-700 mb-2 block">
                                Patient
                            </Label>
                            <PatientSelectCombobox
                                value={selectedPatientId}
                                onValueChange={(id) => {
                                    setSelectedPatientId(id);
                                    if (mode === "add") {
                                        const existing = existingVisitByPatientId?.get(id);
                                        if (existing) {
                                            onExistingPatientSelected?.(existing.visitId);
                                        }
                                    }
                                }}
                                options={patientOptionsWithInitial}
                                disabled={mode === "edit"}
                                placeholder="Select patient"
                                triggerClassName="h-8"
                            />
                        </div>

                        {/* Diagnosis - Tag System */}
                        <div>
                            <Label className="text-sm font-medium text-slate-700 mb-2 block">
                                Diagnosis
                            </Label>
                            <div className="relative" ref={diagnosisComboRef}>
                                <Input
                                    value={diagnosisSearch}
                                    onChange={(e) => {
                                        setDiagnosisSearch(e.target.value);
                                        setShowDiagnosisDropdown(true);
                                    }}
                                    onFocus={() => setShowDiagnosisDropdown(true)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            void handleDiagnosisInputConfirm();
                                        }
                                    }}
                                    className="h-10 text-sm"
                                    placeholder="Search and select diagnoses..."
                                />

                                {showDiagnosisDropdown && (filteredDiagnoses.length > 0 || canAddCustomDiagnosis) && (
                                    <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-auto">
                                        {filteredDiagnoses.map(diagnosis => (
                                            <div
                                                key={diagnosis}
                                                onClick={() => addDiagnosis(diagnosis)}
                                                className="px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm"
                                            >
                                                {diagnosis}
                                            </div>
                                        ))}
                                        {canAddCustomDiagnosis && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    void persistAndAddDiagnosis(normalizedDiagnosisSearch);
                                                }}
                                                className="w-full text-left px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm border-t border-slate-100 text-primary"
                                            >
                                                Add {normalizedDiagnosisSearch}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {selectedDiagnoses.length > 0 && (
                                <div className="flex flex-wrap gap-2 mt-3">
                                    {selectedDiagnoses.map(diagnosis => (
                                        <div
                                            key={diagnosis}
                                            className="inline-flex items-center space-x-1.5 bg-blue-50 text-blue-700 px-3 py-1.5 rounded-full text-sm border border-blue-200"
                                        >
                                            <span>{diagnosis}</span>
                                            <button
                                                type="button"
                                                onClick={() => removeDiagnosis(diagnosis)}
                                                className="hover:bg-blue-100 rounded-full p-0.5"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Treatment - Tag System */}
                        <div>
                            <Label className="text-sm font-medium text-slate-700 mb-2 block">
                                Treatment Plan
                            </Label>
                            <div className="relative" ref={treatmentComboRef}>
                                <Input
                                    value={treatmentSearch}
                                    onChange={(e) => {
                                        setTreatmentSearch(e.target.value);
                                        setShowTreatmentDropdown(true);
                                    }}
                                    onFocus={() => setShowTreatmentDropdown(true)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            void handleTreatmentInputConfirm();
                                        }
                                    }}
                                    className="h-10 text-sm"
                                    placeholder="Search and select treatments..."
                                    autoComplete="off"
                                />

                                {showTreatmentDropdown && (filteredTreatments.length > 0 || canAddCustomTreatment) && (
                                    <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-auto">
                                        {filteredTreatments.map(treatment => (
                                            <div
                                                key={treatment}
                                                onClick={() => addTreatment(treatment)}
                                                className="px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm"
                                            >
                                                {treatment}
                                            </div>
                                        ))}
                                        {canAddCustomTreatment && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    persistAndAddTreatment(normalizedTreatmentSearch);
                                                }}
                                                className="w-full text-left px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm border-t border-slate-100 text-primary"
                                            >
                                                Add {normalizedTreatmentSearch}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {selectedTreatments.length > 0 && (
                                <div className="flex flex-wrap gap-2 mt-3">
                                    {selectedTreatments.map(treatment => (
                                        <div
                                            key={treatment}
                                            className="inline-flex items-center space-x-1.5 bg-green-50 text-green-700 px-3 py-1.5 rounded-full text-sm border border-green-200"
                                        >
                                            <span>{treatment}</span>
                                            <button
                                                type="button"
                                                onClick={() => removeTreatment(treatment)}
                                                className="hover:bg-green-100 rounded-full p-0.5"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Followup Checkbox */}
                        <div className="flex items-center space-x-2 mt-4">
                            <Checkbox
                                checked={showFollowupPdfUpload}
                                onCheckedChange={(checked) => setShowFollowupPdfUpload(checked as boolean)}
                                id="followup-clinic"
                            />
                            <Label htmlFor="followup-clinic" className="text-sm font-medium text-slate-700">
                                Follow-up required
                            </Label>
                        </div>

                        {/* PDF Upload */}
                        {showFollowupPdfUpload && (
                            <div>
                                <Label className="text-sm font-medium text-slate-700 mb-2 block">
                                    Attach Medical Records (PDF)
                                </Label>

                                {!uploadedFile ? (
                                    <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 hover:border-blue-400 transition-colors">
                                        <input
                                            type="file"
                                            id="pdf-upload-clinic"
                                            accept=".pdf"
                                            className="hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file && file.type === 'application/pdf') {
                                                    setUploadedFile(file);
                                                }
                                            }}
                                        />
                                        <label
                                            htmlFor="pdf-upload-clinic"
                                            className="flex flex-col items-center cursor-pointer"
                                        >
                                            <Upload className="w-10 h-10 text-slate-400 mb-3" />
                                            <p className="text-sm font-medium text-slate-700 mb-1">Click to upload PDF</p>
                                            <p className="text-xs text-slate-500">or drag and drop your file here</p>
                                            <p className="text-xs text-slate-400 mt-2">PDF files only, max 10MB</p>
                                        </label>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {/* File info header */}
                                        <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                                            <div className="flex items-center space-x-3">
                                                <File className="w-6 h-6 text-green-600" />
                                                <div>
                                                    <p className="text-sm font-medium text-green-900">{uploadedFile.name}</p>
                                                    <p className="text-xs text-green-700">{(uploadedFile.size / 1024).toFixed(2)} KB</p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    setUploadedFile(null);
                                                }}
                                                className="text-red-500 hover:text-red-700 p-2"
                                            >
                                                <X className="w-5 h-5" />
                                            </button>
                                        </div>

                                        {/* PDF File Info */}
                                        <div className="border border-slate-200 rounded-lg p-4 bg-white">
                                            <p className="text-xs text-slate-600 text-center">PDF file attached successfully</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}          </form>
                </div>

                <DrawerFooter className="px-6 py-4 border-t border-slate-200 flex-shrink-0">
                    <div className="flex flex-wrap items-center justify-end gap-3">
                        {mode === "edit" && hasUnsavedChanges ? (
                            <span className="mr-auto text-xs text-slate-500">
                                Save your changes first to mark this visit as &ldquo;Need to check again&rdquo;.
                            </span>
                        ) : null}
                        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
                            Cancel
                        </Button>
                        {mode === "edit" ? (
                            <Button
                                type="button"
                                variant="outline"
                                className="border-orange-500 text-orange-700 hover:bg-orange-50 dark:border-orange-500 dark:text-orange-400 dark:hover:bg-orange-950/40"
                                disabled={isSubmitting || hasUnsavedChanges}
                                title={
                                    hasUnsavedChanges
                                        ? "Save your changes first before marking as need to check again"
                                        : undefined
                                }
                                onClick={(e) => handleSubmit(e, "check-again")}
                            >
                                Need to check again
                            </Button>
                        ) : null}
                        <Button type="button" onClick={(e) => handleSubmit(e, "completed")} disabled={isSubmitting}>
                            {mode === "edit" ? "Save Changes" : "Add to Queue"}
                        </Button>
                    </div>
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    );
}
