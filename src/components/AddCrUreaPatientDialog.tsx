import React, { useEffect, useMemo, useState } from "react";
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
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@ui/select";
import { X } from "lucide-react";
import { toast } from "sonner";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { createLabTest, fetchRecentLabTests } from "../store/slices/labsSlice";
import { runWithToast } from "../lib/mutationFeedback";
import {
  fetchAdultPatients,
  fetchPediatricPatients,
} from "../store/slices/patientsSlice";

interface AddCrUreaPatientDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** When true, form controls are disabled (e.g. guest users). */
  readOnly?: boolean;
}

export const AddCrUreaPatientDialog: React.FC<AddCrUreaPatientDialogProps> = ({
  isOpen,
  onClose,
  readOnly = false,
}) => {
  const dispatch = useAppDispatch();
  const { adultPatients, pediatricPatients } = useAppSelector((s) => s.patients);

  useEffect(() => {
    if (isOpen) {
      dispatch(fetchAdultPatients({ page: 1, limit: 500 }));
      dispatch(fetchPediatricPatients({ page: 1, limit: 500 }));
    }
  }, [isOpen, dispatch]);

  const patientOptions = useMemo(
    () => [
      ...adultPatients.map((p) => ({
        id: p._id,
        label: `${p.patientName} (${p.patientCode})`,
      })),
      ...pediatricPatients.map((p) => ({
        id: p._id,
        label: `${p.patientName} (${p.patientCode})`,
      })),
    ],
    [adultPatients, pediatricPatients]
  );

  const [patientId, setPatientId] = useState("");
  const [createValue, setCreateValue] = useState("");
  const [ureaValue, setUreaValue] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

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
          dispatch(
            createLabTest({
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
          ).unwrap(),
        {
          loading: "Saving Cr/Urea lab...",
          success: "Cr/Urea lab saved",
          error: "Failed to save",
        },
      );
      dispatch(fetchRecentLabTests());
      onClose();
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
      <DrawerContent fullscreen className="p-0 gap-0 overflow-y-auto">
        <div className="w-full h-full bg-white dark:bg-slate-900 overflow-y-auto">
        <DrawerHeader className="px-4">
          <div className="w-full flex justify-end">
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="w-5 h-5" />
            </Button>
          </div>
          <DrawerTitle>Add Patient to Cr/Urea Lab</DrawerTitle>
          <DrawerDescription>
            Enter Creatinine and Urea values to calculate the ratio.
          </DrawerDescription>
        </DrawerHeader>
        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 gap-6 overflow-y-auto p-4 items-center"
        >
          <div className="flex flex-col gap-2 w-full">
            <Label>Patient</Label>
            <Select value={patientId} onValueChange={setPatientId} disabled={readOnly || isSubmitting}>
              <SelectTrigger>
                <SelectValue placeholder="Select patient" />
              </SelectTrigger>
              <SelectContent>
                {patientOptions.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2 w-full">
            <Label htmlFor="create-value" className="text-left w-40">
              Creatinine
            </Label>
            <Input
              id="create-value"
              value={createValue}
              onChange={(e) => setCreateValue(e.target.value)}
              className="flex-1"
              type="number"
              step="0.01"
              disabled={readOnly || isSubmitting}
            />
          </div>

          <div className="flex flex-col gap-2 w-full">
            <Label htmlFor="urea-value" className="text-left w-40">
              Urea
            </Label>
            <Input
              id="urea-value"
              value={ureaValue}
              onChange={(e) => setUreaValue(e.target.value)}
              className="flex-1"
              type="number"
              step="0.01"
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

          <DrawerFooter className="mt-6 w-full gap-2 sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {readOnly ? 'Close' : 'Cancel'}
            </Button>
            {!readOnly && <Button type="submit" disabled={isSubmitting}>Submit Values</Button>}
          </DrawerFooter>
        </form>
        </div>
      </DrawerContent>
    </Drawer>
  );
};
