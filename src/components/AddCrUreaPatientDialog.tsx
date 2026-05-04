import React, { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from "@ui/drawer";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { Separator } from "@ui/separator";
import { PatientSelectCombobox } from "@ui/patient-select-combobox";
import { X } from "lucide-react";
import { toast } from "sonner";
import { createLabTestApi, updateLabTestApi } from "../lib/labsApi";
import { runWithToast } from "../lib/mutationFeedback";
import { useFormTelemetry } from "../lib/formTelemetry";
import { queryKeys, useAdultPatientsQuery, usePediatricPatientsQuery, useRecentLabTestsQuery } from "../lib/queries";
import type { LabTest } from "../lib/types/domain";

interface AddCrUreaPatientDialogProps {
  isOpen: boolean;
  onClose: () => void;
  initialTest?: LabTest | null;
  /** When true, form controls are disabled (e.g. guest users). */
  readOnly?: boolean;
}

export const AddCrUreaPatientDialog: React.FC<AddCrUreaPatientDialogProps> = ({
  isOpen,
  onClose,
  initialTest = null,
  readOnly = false,
}) => {
  const queryClient = useQueryClient();
  const { markSubmitted } = useFormTelemetry("add-cr-urea-test", "Add / Edit Cr/Urea Lab", isOpen);
  const adultPatientsQ = useAdultPatientsQuery({
    page: 1,
    limit: 500,
    search: "",
    enabled: isOpen,
  });
  const pedPatientsQ = usePediatricPatientsQuery({
    page: 1,
    limit: 500,
    search: "",
    enabled: isOpen,
  });
  const adultPatients = adultPatientsQ.data?.data ?? [];
  const pediatricPatients = pedPatientsQ.data?.data ?? [];
  const recentLabsQuery = useRecentLabTestsQuery({
    page: 1,
    limit: 500,
    search: "",
    testType: "cr_urea",
    includeFinished: false,
    statusFilter: "all",
  });
  const recentTests = recentLabsQuery.data?.data ?? [];
  const [selectedExistingTest, setSelectedExistingTest] = useState<LabTest | null>(null);
  const activeTest = selectedExistingTest ?? initialTest ?? null;
  const existingCrUreaByPatient = useMemo(() => {
    const map = new Map<string, LabTest>();
    for (const test of recentTests) {
      if (test.testType !== "cr_urea" || !test.patientId) continue;
      const prev = map.get(test.patientId);
      const ts = test.testDate || test.createdAt || "";
      const prevTs = prev ? (prev.testDate || prev.createdAt || "") : "";
      if (!prev || ts > prevTs) map.set(test.patientId, test);
    }
    return map;
  }, [recentTests]);

  const patientOptions = useMemo(
    () => [
      ...adultPatients
        .filter((p) => existingCrUreaByPatient.get(p._id)?.status === "in")
        .map((p) => ({
        id: p._id,
        label: `${p.patientName} (${p.patientCode})`,
        badgeLabel: existingCrUreaByPatient.has(p._id) ? "Existing" : undefined,
      })),
      ...pediatricPatients
        .filter((p) => existingCrUreaByPatient.get(p._id)?.status === "in")
        .map((p) => ({
        id: p._id,
        label: `${p.patientName} (${p.patientCode})`,
        badgeLabel: existingCrUreaByPatient.has(p._id) ? "Existing" : undefined,
      })),
    ],
    [adultPatients, existingCrUreaByPatient, pediatricPatients]
  );

  const [patientId, setPatientId] = useState("");
  const [createValue, setCreateValue] = useState("");
  const [ureaValue, setUreaValue] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isEditing = Boolean(activeTest?._id);
  const getCrUreaSnapshotFromForm = () => ({ createValue, ureaValue });
  const getCrUreaSnapshotFromTest = (test: LabTest) => ({
    createValue:
      test.crUrea?.creatinine !== undefined ? String(test.crUrea.creatinine) : "",
    ureaValue: test.crUrea?.urea !== undefined ? String(test.crUrea.urea) : "",
  });
  const isCrUreaSnapshotEmpty = (snap: Record<string, string>) =>
    Object.values(snap).every((v) => String(v).trim() === "");

  useEffect(() => {
    if (!isOpen) return;
    if (!activeTest) return;
    setPatientId(activeTest.patientId ?? "");
    setCreateValue(
      activeTest.crUrea?.creatinine !== undefined
        ? String(activeTest.crUrea.creatinine)
        : ""
    );
    setUreaValue(
      activeTest.crUrea?.urea !== undefined ? String(activeTest.crUrea.urea) : ""
    );
  }, [activeTest, isOpen]);

  const crUreaRatio =
    createValue && ureaValue
      ? (parseFloat(createValue) / parseFloat(ureaValue)).toFixed(2)
      : "N/A";

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (readOnly) return;
    if (!patientId) {
      toast.error("Select a patient");
      return;
    }
    const cr = parseFloat(createValue);
    const ur = parseFloat(ureaValue);
    if (!Number.isFinite(cr) || !Number.isFinite(ur)) {
      toast.error("Enter valid creatinine and urea");
      return;
    }
    const p = [...adultPatients, ...pediatricPatients].find((x) => x._id === patientId);
    setIsSubmitting(true);
    try {
      await runWithToast(
        () =>
          isEditing && activeTest
            ? updateLabTestApi(activeTest._id, {
                patientId,
                patientName: p?.patientName ?? "Patient",
                patientCode: p?.patientCode,
                status: "completed",
                crUrea: {
                  creatinine: cr,
                  urea: ur,
                },
              })
            : createLabTestApi({
                patientId,
                patientName: p?.patientName ?? "Patient",
                patientCode: p?.patientCode,
                testType: "cr_urea",
                status: "completed",
                crUrea: {
                  creatinine: cr,
                  urea: ur,
                },
              }),
        {
          loading: isEditing ? "Updating Cr/Urea lab..." : "Saving Cr/Urea lab...",
          success: isEditing ? "Cr/Urea lab updated" : "Cr/Urea lab saved",
          error: "Failed to save",
        }
      );
      void queryClient.invalidateQueries({ queryKey: ["labs", "recent"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.labs.statistics });
      markSubmitted();
      onClose();
      setSelectedExistingTest(null);
      setPatientId("");
      setCreateValue("");
      setUreaValue("");
    } catch {
      // toast handled by helper
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Drawer
      direction="bottom"
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DrawerContent fullscreen className="p-0 gap-0">
        <div className="w-full h-full bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
        <DrawerHeader className="px-4">
          <div className="w-full flex justify-end">
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="w-5 h-5" />
            </Button>
          </div>
          <DrawerTitle>
            {isEditing ? "Edit Cr/Urea Lab" : "Add Patient to Cr/Urea Lab"}
          </DrawerTitle>
          <DrawerDescription>
            Enter Creatinine and Urea values to calculate the ratio.
          </DrawerDescription>
        </DrawerHeader>
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex flex-col flex-1 min-h-0 gap-6 overflow-y-auto p-4 items-center">
            <div className="flex flex-col gap-2 w-full">
              <Label htmlFor="cr-urea-lab-patient">
                Patient{" "}
                <span className="text-destructive" aria-hidden>
                  *
                </span>
              </Label>
              <PatientSelectCombobox
                id="cr-urea-lab-patient"
                required={!readOnly}
                value={patientId}
                onValueChange={(id) => {
                  setPatientId(id);
                  const existing = existingCrUreaByPatient.get(id);
                  if (existing) {
                    const current = getCrUreaSnapshotFromForm();
                    const existingSnapshot = getCrUreaSnapshotFromTest(existing);
                    const hasUserInput = !isCrUreaSnapshotEmpty(current);
                    const sameAsExisting =
                      JSON.stringify(current) === JSON.stringify(existingSnapshot);
                    if (hasUserInput && !sameAsExisting) {
                      const shouldFill = window.confirm(
                        "Would you like to fill in the existing patient data or leave as is?",
                      );
                      if (!shouldFill) {
                        setSelectedExistingTest(null);
                        return;
                      }
                    }
                    setSelectedExistingTest(existing);
                  } else {
                    setSelectedExistingTest(null);
                  }
                }}
                options={patientOptions}
                disabled={readOnly || isSubmitting}
                placeholder="Select patient"
              />
            </div>

            <div className="flex flex-col gap-2 w-full">
              <Label htmlFor="create-value" className="text-left w-40">
                Creatinine{" "}
                <span className="text-destructive" aria-hidden>
                  *
                </span>
              </Label>
              <Input
                id="create-value"
                value={createValue}
                onChange={(e) => setCreateValue(e.target.value)}
                className="flex-1"
                type="number"
                step="0.01"
                required={!readOnly}
                disabled={readOnly || isSubmitting}
              />
            </div>

            <div className="flex flex-col gap-2 w-full">
              <Label htmlFor="urea-value" className="text-left w-40">
                Urea{" "}
                <span className="text-destructive" aria-hidden>
                  *
                </span>
              </Label>
              <Input
                id="urea-value"
                value={ureaValue}
                onChange={(e) => setUreaValue(e.target.value)}
                className="flex-1"
                type="number"
                step="0.01"
                required={!readOnly}
                disabled={readOnly || isSubmitting}
              />
            </div>

            <Separator className="my-4" />

            <div className="flex flex-col gap-2 w-full">
              <Label className="text-left w-40">Cr/Urea Ratio</Label>
              <div className="flex-1 px-3 py-2 border border-border rounded-md bg-muted text-foreground">
                {crUreaRatio}
              </div>
            </div>
          </div>

          <DrawerFooter className="w-full gap-2 sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {readOnly ? 'Close' : 'Cancel'}
            </Button>
            {!readOnly && (
              <Button type="submit" disabled={isSubmitting}>
                {isEditing ? "Save Changes" : "Submit Values"}
              </Button>
            )}
          </DrawerFooter>
        </form>
        </div>
      </DrawerContent>
    </Drawer>
  );
};
