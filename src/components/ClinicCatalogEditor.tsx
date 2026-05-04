import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { toastPayloadFromError } from "../lib/userFacingError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@ui/dialog";
import { Badge } from "@ui/badge";
import { Trash2 } from "lucide-react";
import type { ClinicVisit } from "../lib/types/domain";
import { deleteClinicDiagnosisApi, saveClinicDiagnosisApi } from "../lib/clinicCatalogApi";
import { queryKeys, useClinicDiagnosesQuery } from "../lib/queries";
import { useFormTelemetry } from "../lib/formTelemetry";

interface ClinicCatalogEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clinicType: ClinicVisit["clinicType"];
  clinicName: string;
}

export function ClinicCatalogEditor({
  open,
  onOpenChange,
  clinicType,
  clinicName,
}: ClinicCatalogEditorProps) {
  const queryClient = useQueryClient();
  const { markSubmitted } = useFormTelemetry(
    "clinic-catalog-editor",
    `Clinic Catalog Editor — ${clinicName}`,
    open,
  );
  const diagnosesQuery = useClinicDiagnosesQuery(clinicType, open);
  const loading = diagnosesQuery.isLoading;
  const [newDiagnosis, setNewDiagnosis] = useState("");

  const diagnoses = useMemo(
    () => diagnosesQuery.data?.data ?? [],
    [diagnosesQuery.data?.data],
  );

  const saveMutation = useMutation({
    mutationFn: (value: string) => saveClinicDiagnosisApi(clinicType, value),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clinicCatalog.diagnoses(clinicType) });
    },
    onError: (err: unknown) => {
      const p = toastPayloadFromError(err, { fallbackTitle: "Failed to save diagnosis" });
      toast.error(p.title, { description: p.description });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (value: string) => deleteClinicDiagnosisApi(clinicType, value),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clinicCatalog.diagnoses(clinicType) });
    },
    onError: (err: unknown) => {
      const p = toastPayloadFromError(err, { fallbackTitle: "Failed to remove diagnosis" });
      toast.error(p.title, { description: p.description });
    },
  });

  const addDiagnosis = async () => {
    const value = newDiagnosis.trim();
    if (!value) return;
    try {
      await saveMutation.mutateAsync(value);
      markSubmitted();
      setNewDiagnosis("");
    } catch {
      /* toast in onError */
    }
  };

  const removeDiagnosis = async (value: string) => {
    try {
      await deleteMutation.mutateAsync(value);
      markSubmitted();
    } catch {
      /* toast in onError */
    }
  };

  const mutating = saveMutation.isPending || deleteMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit diagnosis list</DialogTitle>
          <DialogDescription>
            Manage clinic-specific suggestions for {clinicName}.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-3">
          <Label>Diagnoses</Label>
          <div className="flex gap-2">
            <Input
              value={newDiagnosis}
              onChange={(e) => setNewDiagnosis(e.target.value)}
              placeholder="Add diagnosis"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void addDiagnosis();
                }
              }}
            />
            <Button type="button" onClick={() => void addDiagnosis()} disabled={loading || mutating}>
              Add
            </Button>
          </div>
          <div className="max-h-64 overflow-y-auto border border-border rounded-md p-2 space-y-2">
            {diagnoses.length === 0 ? (
              <p className="text-sm text-muted-foreground px-1 py-2">No diagnosis suggestions yet.</p>
            ) : (
              diagnoses.map((value) => (
                <div
                  key={value}
                  className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-2 py-1.5"
                >
                  <Badge variant="outline" className="border-border bg-background text-foreground">
                    {value}
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => void removeDiagnosis(value)}
                    disabled={mutating}
                    className="h-7 w-7 text-red-600 hover:text-red-600 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
