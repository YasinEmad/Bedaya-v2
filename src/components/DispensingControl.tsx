import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useDismissOnPointerOutside } from "../hooks/useDismissOnPointerOutside";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { Badge } from "@ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@ui/collapsible";
import { DataTable } from "@ui/data-table";
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from "@ui/drawer";
import { Search, Plus, X, Pencil, Trash2, ChevronDown, AlertTriangle } from "lucide-react";
import { PatientSelectCombobox } from "@ui/patient-select-combobox";
import { MedicineSelectCombobox } from "@ui/medicine-select-combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui/select";
import { toast } from "sonner";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import { useFormTelemetry } from "../lib/formTelemetry";
import type { Medicine } from "../lib/types/domain";
import {
  deleteDispensingApi,
  dispenseMedicineApi,
  updateDispensingApi,
} from "../lib/pharmacyApi";
import {
  queryKeys,
  useAdultPatientsQuery,
  useDispensingHistoryQuery,
  useMedicinesQuery,
  usePediatricPatientsQuery,
} from "../lib/queries";
import { resolvePatientCode } from "../utils/patientDisplay";
import {
  assertWholeDispenseBaseAmount,
  baseUnitLabel,
  convertBaseQuantityToTier,
  defaultDispenseTier,
  dispenseTierOptions,
  findKindInMedicines,
  formatBaseQuantityWithModules,
  isDispenseTierValid,
  medicineTypeForKindInMedicines,
  parseTierAmountInput,
  toBaseQuantity,
} from "../lib/pharmacyUnits";
import type { Kind } from "../lib/types/domain";

type QuantityPartRow = {
  dispenseTier: string;
  tierAmount: string;
};

type MedLine = {
  dispensingId?: string;
  sourceMedicineId?: string;
  sourceKindId?: string;
  /** When editing, base units already dispensed on this line (for stock limit). */
  sourceDispensedBase?: number;
  medicineId: string;
  kindId: string;
  /** Multiple quantity parts in different tiers, e.g. 1 box + 2 strips + 5 pills (deducts stock). */
  quantityParts: QuantityPartRow[];
  /** Pending fulfillment later — never deducted from stock. */
  remainingQuantityParts: QuantityPartRow[];
  kindNameInput: string;
  showKindSuggestions: boolean;
};

/** Matches pharmacy “requests” rows until a real barcode is assigned. */
const PENDING_MEDICINE_BARCODE_PREFIX = "PENDING-";

function isListedForDispensing(m: Medicine): boolean {
  const bc = String(m.barcode ?? "").trim();
  return bc.length > 0 && !bc.startsWith(PENDING_MEDICINE_BARCODE_PREFIX);
}

/** A kind has an "active" threshold when warningThreshold is a positive number. -1/null/undefined disables monitoring. */
function isKindThresholdActive(
  kind: { warningThreshold?: number | null } | undefined | null,
): boolean {
  if (!kind) return false;
  const t = kind.warningThreshold;
  return typeof t === "number" && t > 0;
}

function formatKindOptionLabel(kind: {
  kindName: string;
  medicineType: string;
  expirationDate?: string;
  quantity?: number;
  warningThreshold?: number | null;
  pillsPerStrip?: number;
  stripsPerBox?: number;
  sachetsPerBox?: number;
}) {
  const expiry = kind.expirationDate ? `Exp: ${kind.expirationDate}` : "Exp: —";
  const unit = baseUnitLabel(kind.medicineType as "Pills" | "Effervescent" | "Syrup");
  const stockText =
    typeof kind.quantity === "number" ? ` • Stock: ${kind.quantity} ${unit}` : "";
  const thresholdText = isKindThresholdActive(kind)
    ? ` • Threshold: ${kind.warningThreshold} ${unit}`
    : "";
  return `${kind.kindName} • ${kind.medicineType} • ${expiry}${stockText}${thresholdText}`;
}

function tierLabelForDisplay(tier: string, amount: number): string {
  if (tier === "box") return `${amount} box${amount === 1 ? "" : "es"}`;
  if (tier === "strip") return `${amount} strip${amount === 1 ? "" : "s"}`;
  if (tier === "pill") return `${amount} pill${amount === 1 ? "" : "s"}`;
  if (tier === "sachet") return `${amount} sachet${amount === 1 ? "" : "s"}`;
  return `${amount} bottle${amount === 1 ? "" : "s"}`;
}

/** When a medicine has exactly one kind, pre-fill the line so the user does not have to pick it. */
function singleKindDefaultsForMedicine(
  medicine: Medicine | undefined,
): Pick<
  MedLine,
  "kindId" | "kindNameInput" | "showKindSuggestions" | "quantityParts" | "remainingQuantityParts"
> {
  const kinds = medicine?.kinds ?? [];
  if (kinds.length !== 1) {
    return {
      kindId: "",
      kindNameInput: "",
      showKindSuggestions: false,
      quantityParts: [{ dispenseTier: "pill", tierAmount: "" }],
      remainingQuantityParts: [],
    };
  }
  const k = kinds[0];
  return {
    kindId: k._id,
    kindNameInput: formatKindOptionLabel(k),
    showKindSuggestions: false,
    quantityParts: [{ dispenseTier: defaultDispenseTier(k.medicineType), tierAmount: "" }],
    remainingQuantityParts: [],
  };
}

function emptyMedLine(): MedLine {
  return {
    dispensingId: undefined,
    sourceMedicineId: undefined,
    sourceKindId: undefined,
    sourceDispensedBase: undefined,
    medicineId: "",
    kindId: "",
    quantityParts: [{ dispenseTier: "pill", tierAmount: "" }],
    remainingQuantityParts: [],
    kindNameInput: "",
    showKindSuggestions: false,
  };
}

function serializeRemainingPartsForApi(
  line: MedLine,
): Array<{ dispenseTier: string; tierAmount: number }> {
  return (line.remainingQuantityParts ?? []).map((p) => ({
    dispenseTier: p.dispenseTier,
    tierAmount: parseTierAmountInput(p.tierAmount) ?? 0,
  }));
}

function lineBaseQuantity(
  line: MedLine,
  medicines: Medicine[],
): { ok: true; base: number; kind: Kind } | { ok: false; error: string } {
  const medicine = medicines.find((m) => m._id === line.medicineId);
  const kind = medicine?.kinds?.find((k) => k._id === line.kindId);
  if (!kind) {
    return { ok: false, error: "Kind not found" };
  }
  if (!Array.isArray(line.quantityParts) || line.quantityParts.length === 0) {
    return { ok: false, error: "Add at least one quantity line" };
  }
  let totalBase = 0;
  for (const part of line.quantityParts) {
    let tier = part.dispenseTier;
    if (!isDispenseTierValid(kind.medicineType, tier)) {
      tier = defaultDispenseTier(kind.medicineType);
    }
    const raw = parseTierAmountInput(part.tierAmount);
    const amt = raw ?? 0;
    const conv = toBaseQuantity(kind, tier, amt);
    if (!conv.ok) {
      return conv;
    }
    totalBase += conv.base;
  }
  return { ok: true, base: totalBase, kind };
}

function remainingPartsBaseQuantity(
  line: MedLine,
  medicines: Medicine[],
): { ok: true; base: number; kind: Kind } | { ok: false; error: string } {
  const medicine = medicines.find((m) => m._id === line.medicineId);
  const kind = medicine?.kinds?.find((k) => k._id === line.kindId);
  if (!kind) {
    return { ok: false, error: "Kind not found" };
  }
  const parts = line.remainingQuantityParts ?? [];
  if (parts.length === 0) {
    return { ok: true, base: 0, kind };
  }
  let totalBase = 0;
  for (const part of parts) {
    let tier = part.dispenseTier;
    if (!isDispenseTierValid(kind.medicineType, tier)) {
      tier = defaultDispenseTier(kind.medicineType);
    }
    const raw = parseTierAmountInput(part.tierAmount);
    const amt = raw ?? 0;
    const conv = toBaseQuantity(kind, tier, amt);
    if (!conv.ok) {
      return conv;
    }
    totalBase += conv.base;
  }
  return { ok: true, base: totalBase, kind };
}

function formatDispensedAtInline(value: string): string {
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleString();
}

function DispensingKindField({
  index,
  medItem,
  medicines,
  onMedicineChange,
}: {
  index: number;
  medItem: MedLine;
  medicines: Medicine[];
  onMedicineChange: (index: number, updates: Partial<MedLine>) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const selectedMedicine = medicines.find((m) => m._id === medItem.medicineId);
  const kinds = selectedMedicine?.kinds || [];
  const listOpen = medItem.showKindSuggestions && Boolean(selectedMedicine);
  useDismissOnPointerOutside(listOpen, rootRef, () =>
    onMedicineChange(index, { showKindSuggestions: false })
  );

  const filteredKinds = useMemo(() => {
    const query = medItem.kindNameInput.trim().toLowerCase();
    if (!query) return kinds;
    return kinds.filter((kind) => {
      const label = formatKindOptionLabel({
        kindName: kind.kindName,
        medicineType: kind.medicineType,
        expirationDate: kind.expirationDate,
        quantity: kind.quantity,
        warningThreshold: kind.warningThreshold,
        pillsPerStrip: kind.pillsPerStrip,
        stripsPerBox: kind.stripsPerBox,
        sachetsPerBox: kind.sachetsPerBox,
      }).toLowerCase();
      return label.includes(query);
    });
  }, [kinds, medItem.kindNameInput]);

  return (
    <div className="col-span-1 relative" ref={rootRef}>
      <Label className="text-xs font-semibold text-slate-500 mb-1.5 block">
        Kind
      </Label>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
        <Input
          type="text"
          placeholder="Search kind…"
          value={medItem.kindNameInput}
          onChange={(e) => {
            const nextValue = e.target.value;
            onMedicineChange(index, { kindNameInput: nextValue, showKindSuggestions: true });
            onMedicineChange(index, { kindId: "" });
          }}
          onFocus={() => onMedicineChange(index, { showKindSuggestions: true })}
          className="pl-9 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg"
          autoComplete="off"
          disabled={!medItem.medicineId}
        />
      </div>
      {listOpen && kinds.length > 0 && (
        <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {filteredKinds.map((kind) => {
              const thresholdActive = isKindThresholdActive(kind);
              const thresholdBreached =
                thresholdActive && kind.quantity <= (kind.warningThreshold as number);
              return (
                <div
                  key={kind._id}
                  className="p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-50 dark:border-slate-800 last:border-0"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onMedicineChange(index, {
                      kindId: kind._id,
                      kindNameInput: formatKindOptionLabel(kind),
                      showKindSuggestions: false,
                      quantityParts: [{ dispenseTier: defaultDispenseTier(kind.medicineType), tierAmount: "" }],
                      remainingQuantityParts: [],
                    });
                  }}
                >
                  <div className="flex justify-between items-start gap-3">
                    <div className="min-w-0">
                      <span className="font-medium text-slate-900 dark:text-slate-100">{kind.kindName}</span>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {kind.medicineType} • Exp: {kind.expirationDate || "—"}
                        {thresholdActive
                          ? ` • Threshold: ${kind.warningThreshold} ${baseUnitLabel(kind.medicineType)}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge variant="secondary">
                        Stock: {kind.quantity} {baseUnitLabel(kind.medicineType)}
                      </Badge>
                      {thresholdBreached && (
                        <Badge variant="destructive" className="gap-1 text-[10px]">
                          <AlertTriangle className="w-3 h-3" />
                          Threshold breached
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}

export function DispensingControl() {
  const queryClient = useQueryClient();
  const canEdit = useCanEdit();

  const [isDispenseDialogOpen, setIsDispenseDialogOpen] = useState(false);
  const { markSubmitted: markDispenseSubmitted } = useFormTelemetry(
    "dispense",
    "Dispense Medicines",
    isDispenseDialogOpen,
  );
  const [isMutating, setIsMutating] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [editingPatientDispense, setEditingPatientDispense] = useState<{
    patientId: string;
    lineIds: string[];
  } | null>(null);
  const [medsToDispense, setMedsToDispense] = useState<MedLine[]>([emptyMedLine()]);

  const DISPENSING_PAGE_SIZE = 10;

  const historyQuery = useDispensingHistoryQuery({
    page: 1,
    limit: 200,
    search: "",
    fetchAll: true,
  });
  const dispensingHistory = historyQuery.data?.data ?? [];
  const dispensingTableLoading = historyQuery.isLoading;
  const dispensingTableRefreshing =
    historyQuery.isFetching && !historyQuery.isLoading && Boolean(historyQuery.data);

  const medicinesQuery = useMedicinesQuery();
  const medicines = medicinesQuery.data?.data ?? [];
  const dispensableMedicines = useMemo(
    () => medicines.filter(isListedForDispensing),
    [medicines],
  );

  const adultPatientsQ = useAdultPatientsQuery({ page: 1, limit: 500, search: "" });
  const pedPatientsQ = usePediatricPatientsQuery({ page: 1, limit: 500, search: "" });
  const adultPatients = adultPatientsQ.data?.data ?? [];
  const pediatricPatients = pedPatientsQ.data?.data ?? [];

  useEffect(() => {
    if (!isDispenseDialogOpen) {
      setEditingPatientDispense(null);
      setMedsToDispense((rows) =>
        rows.map((r) => ({ ...r, showKindSuggestions: false }))
      );
    }
  }, [isDispenseDialogOpen]);

  const existingDispensedPatientIds = useMemo(() => {
    return new Set(
      dispensingHistory
        .map((record) => record.patientId)
        .filter((id): id is string => Boolean(id)),
    );
  }, [dispensingHistory]);

  const patientOptions = useMemo(() => {
    const a = adultPatients.map((p) => ({
      id: p._id,
      label: `${p.patientName} (${p.patientCode}) · Adult`,
      badgeLabel: existingDispensedPatientIds.has(p._id) ? "Existing" : undefined,
    }));
    const b = pediatricPatients.map((p) => ({
      id: p._id,
      label: `${p.patientName} (${p.patientCode}) · Pediatric`,
      badgeLabel: existingDispensedPatientIds.has(p._id) ? "Existing" : undefined,
    }));
    return [...a, ...b];
  }, [adultPatients, existingDispensedPatientIds, pediatricPatients]);

  const selectedPatient = useMemo(() => {
    const all = [...adultPatients, ...pediatricPatients];
    return all.find((p) => p._id === selectedPatientId);
  }, [adultPatients, pediatricPatients, selectedPatientId]);

  const selectedPatientName = selectedPatient?.patientName ?? "";

  const patientDispenseLines = useMemo(() => {
    const grouped = new Map<string, typeof dispensingHistory>();
    for (const record of dispensingHistory) {
      if (!record.patientId) continue;
      const existing = grouped.get(record.patientId) ?? [];
      existing.push(record);
      grouped.set(record.patientId, existing);
    }
    for (const [patientId, lines] of grouped) {
      grouped.set(
        patientId,
        [...lines].sort((a, b) => b.dispensedAt.localeCompare(a.dispensedAt)),
      );
    }
    return grouped;
  }, [dispensingHistory]);

  useEffect(() => {
    if (!isDispenseDialogOpen || !selectedPatientId) return;
    const lines = patientDispenseLines.get(selectedPatientId);
    if (!lines || lines.length === 0) {
      setEditingPatientDispense(null);
      setMedsToDispense([emptyMedLine()]);
      return;
    }
    setEditingPatientDispense({
      patientId: selectedPatientId,
      lineIds: lines.map((line) => line._id),
    });
    setMedsToDispense(
      lines.map((line) => {
        const medicine = dispensableMedicines.find((m) => m._id === line.medicineId);
        const kind = medicine?.kinds?.find((k) => k._id === line.kindId);
        const remainingQuantityParts = (() => {
          const rp = line.remainingQuantityParts;
          if (Array.isArray(rp) && rp.length > 0) {
            return rp.map((p) => {
              const tierRaw = String(p.dispenseTier ?? "");
              const tier =
                kind && isDispenseTierValid(kind.medicineType, tierRaw)
                  ? tierRaw
                  : kind
                    ? defaultDispenseTier(kind.medicineType)
                    : tierRaw || "pill";
              return {
                dispenseTier: tier,
                tierAmount: String(p.tierAmount ?? ""),
              };
            });
          }
          const rq = line.remainingQuantity;
          if (typeof rq === "number" && rq > 0 && kind) {
            return [
              {
                dispenseTier: defaultDispenseTier(kind.medicineType),
                tierAmount: String(rq),
              },
            ];
          }
          return [];
        })();
        return {
          dispensingId: line._id,
          sourceMedicineId: line.medicineId,
          sourceKindId: line.kindId,
          sourceDispensedBase: line.quantity,
          medicineId: line.medicineId,
          kindId: line.kindId,
          quantityParts: [
            {
              dispenseTier: kind ? defaultDispenseTier(kind.medicineType) : "pill",
              tierAmount: String(line.quantity),
            },
          ],
          remainingQuantityParts,
          kindNameInput: kind ? formatKindOptionLabel(kind) : line.kindName || "",
          showKindSuggestions: false,
        };
      }),
    );
  }, [dispensableMedicines, isDispenseDialogOpen, patientDispenseLines, selectedPatientId]);

  const handleMedicationChange = (
    index: number,
    updates: Partial<MedLine>
  ) => {
    setMedsToDispense((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...updates } : item))
    );
  };

  const handleQuantityPartChange = (
    medIndex: number,
    partIndex: number,
    updates: Partial<MedLine["quantityParts"][number]>,
  ) => {
    setMedsToDispense((prev) =>
      prev.map((line, i) => {
        if (i !== medIndex) return line;
        const nextParts = line.quantityParts.map((part, j) =>
          j === partIndex ? { ...part, ...updates } : part,
        );
        return { ...line, quantityParts: nextParts };
      }),
    );
  };

  const handleAddQuantityPart = (medIndex: number, medicineType?: Kind["medicineType"]) => {
    setMedsToDispense((prev) =>
      prev.map((line, i) => {
        if (i !== medIndex) return line;
        const defaultTier = medicineType ? defaultDispenseTier(medicineType) : "pill";
        return {
          ...line,
          quantityParts: [...line.quantityParts, { dispenseTier: defaultTier, tierAmount: "" }],
        };
      }),
    );
  };

  const handleRemoveQuantityPart = (medIndex: number, partIndex: number) => {
    setMedsToDispense((prev) =>
      prev.map((line, i) => {
        if (i !== medIndex) return line;
        const next = line.quantityParts.filter((_, j) => j !== partIndex);
        return {
          ...line,
          quantityParts: next.length > 0 ? next : [{ dispenseTier: "pill", tierAmount: "" }],
        };
      }),
    );
  };

  const handleRemainingPartChange = (
    medIndex: number,
    partIndex: number,
    updates: Partial<QuantityPartRow>,
  ) => {
    setMedsToDispense((prev) =>
      prev.map((line, i) => {
        if (i !== medIndex) return line;
        const nextParts = line.remainingQuantityParts.map((part, j) =>
          j === partIndex ? { ...part, ...updates } : part,
        );
        return { ...line, remainingQuantityParts: nextParts };
      }),
    );
  };

  const handleAddRemainingPart = (medIndex: number, medicineType?: Kind["medicineType"]) => {
    setMedsToDispense((prev) =>
      prev.map((line, i) => {
        if (i !== medIndex) return line;
        const defaultTier = medicineType ? defaultDispenseTier(medicineType) : "pill";
        return {
          ...line,
          remainingQuantityParts: [
            ...line.remainingQuantityParts,
            { dispenseTier: defaultTier, tierAmount: "" },
          ],
        };
      }),
    );
  };

  const handleRemoveRemainingPart = (medIndex: number, partIndex: number) => {
    setMedsToDispense((prev) =>
      prev.map((line, i) => {
        if (i !== medIndex) return line;
        const next = line.remainingQuantityParts.filter((_, j) => j !== partIndex);
        return { ...line, remainingQuantityParts: next };
      }),
    );
  };

  const handleAddMedicationField = () => {
    setMedsToDispense([...medsToDispense, emptyMedLine()]);
  };

  const handleRemoveMedicationField = (index: number) => {
    const list = [...medsToDispense];
    list.splice(index, 1);
    setMedsToDispense(list);
  };

  const handleSubmitDispense = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPatientId) {
      toast.error("Select a patient");
      return;
    }
    const patientName = selectedPatientName;
    if (!patientName) {
      toast.error("Patient not found — refresh lists");
      return;
    }

    for (const line of medsToDispense) {
      if (
        !line.medicineId ||
        !dispensableMedicines.some((m) => m._id === line.medicineId)
      ) {
        toast.error("Each line needs an inventoried medicine (pending or barcode-less items cannot be dispensed here)");
        return;
      }
      if (!line.kindId) {
        toast.error("Each line needs a kind");
        return;
      }
      const conv = lineBaseQuantity(line, dispensableMedicines);
      if (!conv.ok) {
        toast.error(conv.error);
        return;
      }
      const rem = remainingPartsBaseQuantity(line, dispensableMedicines);
      if (!rem.ok) {
        toast.error(rem.error);
        return;
      }
      if (conv.base <= 0 && rem.base <= 0) {
        toast.error("Each line needs amount given now and/or remaining later");
        return;
      }
      if (conv.base > 0 && !assertWholeDispenseBaseAmount(conv.base)) {
        toast.error("Dispensed amount must be a positive whole number in base units");
        return;
      }
      if (rem.base > 0 && !assertWholeDispenseBaseAmount(rem.base)) {
        toast.error("Remaining-later total must be a positive whole number in base units");
        return;
      }
    }

    try {
      setIsMutating(true);
      const toPayloadLine = (line: MedLine) => {
        const conv = lineBaseQuantity(line, dispensableMedicines);
        if (!conv.ok) {
          throw new Error(conv.error);
        }
        const rem = remainingPartsBaseQuantity(line, dispensableMedicines);
        if (!rem.ok) {
          throw new Error(rem.error);
        }
        const medicine = dispensableMedicines.find((m) => m._id === line.medicineId);
        const kind = conv.kind;
        return {
          kindId: line.kindId,
          quantity: conv.base,
          remainingQuantityParts: serializeRemainingPartsForApi(line),
          notes: `Dispensed from ${medicine?.name} - ${kind.kindName}${kind.expirationDate ? ` (Exp: ${kind.expirationDate})` : ""}`,
        };
      };
      await runWithToast(async () => {
        if (!editingPatientDispense || editingPatientDispense.patientId !== selectedPatientId) {
          await dispenseMedicineApi({
            patientId: selectedPatientId,
            patientName,
            patientCode: selectedPatient?.patientCode,
            lines: medsToDispense.map(toPayloadLine),
          });
          return;
        }

        const submittedExistingIds = new Set(
          medsToDispense
            .map((line) => line.dispensingId)
            .filter((id): id is string => Boolean(id)),
        );
        const lineIdsToDelete = new Set(
          editingPatientDispense.lineIds.filter((id) => !submittedExistingIds.has(id)),
        );
        const linesToUpdate: Array<{
          id: string;
          quantity: number;
          notes: string;
          remainingQuantityParts: Array<{ dispenseTier: string; tierAmount: number }>;
        }> = [];
        const linesToCreate: MedLine[] = [];

        for (const line of medsToDispense) {
          if (!line.dispensingId) {
            linesToCreate.push(line);
            continue;
          }
          const conv = lineBaseQuantity(line, dispensableMedicines);
          if (!conv.ok) {
            throw new Error(conv.error);
          }
          const baseQty = conv.base;
          const medicine = dispensableMedicines.find((m) => m._id === line.medicineId);
          const kind = conv.kind;
          const notes = `Dispensed from ${medicine?.name} - ${kind.kindName}${kind.expirationDate ? ` (Exp: ${kind.expirationDate})` : ""}`;
          const kindChanged =
            line.sourceMedicineId !== line.medicineId || line.sourceKindId !== line.kindId;
          if (kindChanged) {
            lineIdsToDelete.add(line.dispensingId);
            linesToCreate.push({
              ...line,
              dispensingId: undefined,
              sourceDispensedBase: undefined,
              sourceMedicineId: line.medicineId,
              sourceKindId: line.kindId,
            });
            continue;
          }
          linesToUpdate.push({
            id: line.dispensingId,
            quantity: baseQty,
            notes,
            remainingQuantityParts: serializeRemainingPartsForApi(line),
          });
        }

        for (const lineId of lineIdsToDelete) {
          await deleteDispensingApi(lineId);
        }
        for (const line of linesToUpdate) {
          await updateDispensingApi(
            line.id,
            line.quantity,
            line.notes,
            line.remainingQuantityParts,
          );
        }
        if (linesToCreate.length > 0) {
          await dispenseMedicineApi({
            patientId: selectedPatientId,
            patientName,
            patientCode: selectedPatient?.patientCode,
            lines: linesToCreate.map(toPayloadLine),
          });
        }
      }, {
        loading: editingPatientDispense ? "Updating dispensing..." : "Dispensing medicines...",
        success: editingPatientDispense ? "Dispensing updated" : "Dispensed",
        error: editingPatientDispense ? "Update failed — please try again" : "Dispense failed — please try again",
      });
      markDispenseSubmitted();
      setIsDispenseDialogOpen(false);
      setSelectedPatientId("");
      setEditingPatientDispense(null);
      setMedsToDispense([emptyMedLine()]);
      void queryClient.invalidateQueries({ queryKey: ["pharmacy", "dispensing"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pharmacy.medicines });
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleEditDispensing = async (
    dispensingId: string,
    kindId: string,
    currentQuantity: number,
    currentNotes?: string,
  ) => {
    const mt = medicineTypeForKindInMedicines(medicines, kindId);
    const unitLabel = mt ? baseUnitLabel(mt) : "units";
    const next = window.prompt(
      `Enter new quantity (${unitLabel}, whole number):`,
      String(currentQuantity),
    );
    if (next === null) return;
    const quantity = Number.parseInt(String(next).trim(), 10);
    if (!Number.isInteger(quantity) || quantity < 0) {
      toast.error("Invalid quantity");
      return;
    }
    const notes = window.prompt("Edit notes (optional):", currentNotes ?? "");
    try {
      setIsMutating(true);
      await runWithToast(
        async () => {
          await updateDispensingApi(dispensingId, quantity, notes ?? undefined);
          void queryClient.invalidateQueries({ queryKey: ["pharmacy", "dispensing"] });
          void queryClient.invalidateQueries({ queryKey: queryKeys.pharmacy.medicines });
        },
        {
          loading: "Updating dispensing...",
          success: "Dispensing updated",
          error: "Failed to update dispensing",
        },
      );
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteDispensing = async (dispensingId: string) => {
    const confirmed = window.confirm(
      "Delete this dispensing line and restore stock?",
    );
    if (!confirmed) return;
    try {
      setIsMutating(true);
      await runWithToast(
        async () => {
          await deleteDispensingApi(dispensingId);
          void queryClient.invalidateQueries({ queryKey: ["pharmacy", "dispensing"] });
          void queryClient.invalidateQueries({ queryKey: queryKeys.pharmacy.medicines });
        },
        {
          loading: "Removing dispensing...",
          success: "Dispensing removed",
          error: "Failed to remove dispensing",
        },
      );
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const openPatientInEditMode = (patientId: string) => {
    if (!canEdit || !patientId) return;
    setSelectedPatientId(patientId);
    setIsDispenseDialogOpen(true);
  };

  const tableRows = useMemo(() => {
    const groupedOrders = new Map<
      string,
      {
        patientId: string;
        patientCode: string;
        patientName: string;
        latestDispensedAt: string;
        medications: Array<{
          dispensingId: string;
          kindId: string;
          medicineName: string;
          kindName: string;
          quantity: number;
          remainingQuantity?: number;
          dispensedAt: string;
          notes?: string;
        }>;
      }
    >();

    dispensingHistory.forEach((record) => {
      const patientCode = resolvePatientCode(
        record.patientId,
        adultPatients,
        pediatricPatients,
        record.patientCode
      );
      const orderKey = record.patientId || record.patientName || record._id;
      const existingOrder = groupedOrders.get(orderKey);

      const medicationLine = {
        dispensingId: record._id,
        kindId: record.kindId,
        medicineName: record.medicineName || "Unknown medicine",
        kindName: record.kindName || "Unknown kind",
        quantity: record.quantity,
        remainingQuantity:
          typeof record.remainingQuantity === "number" ? record.remainingQuantity : undefined,
        dispensedAt: record.dispensedAt,
        notes: record.notes,
      };

      if (existingOrder) {
        existingOrder.medications.push(medicationLine);
        if (record.dispensedAt > existingOrder.latestDispensedAt) {
          existingOrder.latestDispensedAt = record.dispensedAt;
        }
      } else {
        groupedOrders.set(orderKey, {
          patientId: record.patientId,
          patientCode,
          patientName: record.patientName,
          latestDispensedAt: record.dispensedAt,
          medications: [medicationLine],
        });
      }
    });

    return Array.from(groupedOrders.values())
      .map((order) => ({
        ...order,
        medications: [...order.medications].sort((a, b) => b.dispensedAt.localeCompare(a.dispensedAt)),
        medicationsText: order.medications
          .map((line) => {
            const kind = findKindInMedicines(medicines, line.kindId);
            const qtyText = kind
              ? formatBaseQuantityWithModules(kind, line.quantity)
              : `${line.quantity} ${medicineTypeForKindInMedicines(medicines, line.kindId) ? baseUnitLabel(medicineTypeForKindInMedicines(medicines, line.kindId)!) : "units"}`;
            const pend =
              typeof line.remainingQuantity === "number" &&
              line.remainingQuantity > 0 &&
              kind
                ? formatBaseQuantityWithModules(kind, line.remainingQuantity)
                : "";
            const pendSuffix = pend ? ` · pending ${pend}` : "";
            return `${line.medicineName} - ${line.kindName} · given ${qtyText}${pendSuffix} — ${formatDispensedAtInline(line.dispensedAt)}`;
          })
          .join(", "),
      }))
      .sort((a, b) => b.latestDispensedAt.localeCompare(a.latestDispensedAt));
  }, [dispensingHistory, adultPatients, pediatricPatients, medicines]);

  const dispensingColumns = [
    {
      key: "patientCode",
      header: "Patient code",
      width: "w-40",
      render: (v: string) => (
        <span className="font-mono text-xs text-slate-800 whitespace-nowrap">{v}</span>
      ),
    },
    {
      key: "patientName",
      header: "Name",
      render: (v: string) => (
        <span className="font-medium text-sm text-slate-900">{v}</span>
      ),
    },
    {
      key: "medicationsText",
      header: "Medications",
      render: (
        _v: string,
        row: {
          medications: Array<{
            dispensingId: string;
            kindId: string;
            medicineName: string;
            kindName: string;
            quantity: number;
            remainingQuantity?: number;
            dispensedAt: string;
            notes?: string;
          }>;
        }
      ) => (
        <div className="flex flex-col gap-1">
          {row.medications.map((line, index) => (
            <div key={`${line.dispensingId}-${index}`} className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs w-fit">
                {(() => {
                  const kind = findKindInMedicines(medicines, line.kindId);
                  const qtyText = kind
                    ? formatBaseQuantityWithModules(kind, line.quantity)
                    : `${line.quantity}`;
                  const pend =
                    typeof line.remainingQuantity === "number" &&
                    line.remainingQuantity > 0 &&
                    kind
                      ? formatBaseQuantityWithModules(kind, line.remainingQuantity)
                      : "";
                  const pendSuffix = pend ? ` · pending ${pend}` : "";
                  return `${line.medicineName} - ${line.kindName} · given ${qtyText}${pendSuffix} — ${formatDispensedAtInline(line.dispensedAt)}`;
                })()}
              </Badge>
              {canEdit && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleEditDispensing(
                        line.dispensingId,
                        line.kindId,
                        line.quantity,
                        line.notes,
                      );
                    }}
                    disabled={isMutating}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-red-600 hover:text-red-700"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleDeleteDispensing(line.dispensingId);
                    }}
                    disabled={isMutating}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </>
              )}
            </div>
          ))}
        </div>
      ),
    },
    {
      key: "latestDispensedAt",
      header: "Latest Dispense",
      render: (v: string) => (
        <span className="text-sm text-slate-500">
          {v ? new Date(v).toLocaleString() : "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Card className="border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden bg-white dark:bg-slate-900">
        <CardHeader className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 px-6 py-5">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Dispensing
              </CardTitle>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                History from the pharmacy API
              </p>
            </div>
            {canEdit && (
            <Drawer
              direction="bottom"
              open={isDispenseDialogOpen}
              onOpenChange={setIsDispenseDialogOpen}
            >
              <DrawerTrigger asChild>
                <Button className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200">
                  <Plus className="w-4 h-4 mr-2" /> Dispense medicine
                </Button>
              </DrawerTrigger>
              <DrawerContent fullscreen className="p-0 gap-0">
                <div className="bg-white dark:bg-slate-900 w-full h-full overflow-hidden flex flex-col">
                  <DrawerHeader className="px-8 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="flex w-full items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <DrawerTitle className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                          {editingPatientDispense ? "Edit dispensing" : "Dispense medicine"}
                        </DrawerTitle>
                        <DrawerDescription className="text-left text-slate-500 dark:text-slate-400">
                          {editingPatientDispense
                            ? "Existing patient entry loaded. Edit lines instead of creating duplicates."
                            : "Select patient, medicine, and kind from inventory."}
                        </DrawerDescription>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="shrink-0"
                        onClick={() => setIsDispenseDialogOpen(false)}
                      >
                        <X className="w-5 h-5" />
                      </Button>
                    </div>
                  </DrawerHeader>

                  <form
                    id="dispense-form"
                    onSubmit={handleSubmitDispense}
                    className="flex-1 overflow-y-auto p-8 space-y-8"
                  >
                    <div className="flex flex-col gap-3">
                      <Label
                        htmlFor="patient-select"
                        className="text-sm font-semibold text-slate-900"
                      >
                        Patient
                      </Label>
                      <PatientSelectCombobox
                        id="patient-select"
                        value={selectedPatientId}
                        onValueChange={setSelectedPatientId}
                        options={patientOptions}
                        disabled={isMutating}
                        placeholder="Select patient…"
                        triggerClassName="h-8 bg-slate-50 border-slate-200 rounded-xl"
                      />
                      <p className="text-xs text-slate-500">
                        Patients with previous dispensing are marked as <span className="font-medium">Existing dispensing</span>.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        Lines
                      </h3>

                      {medsToDispense.map((medItem, index) => (
                        <div
                          key={index}
                          className="flex flex-col gap-4 border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 p-5 rounded-xl"
                        >
                          <div className="flex justify-between items-center">
                            <Badge variant="outline">#{index + 1}</Badge>
                            {medsToDispense.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-red-500"
                                onClick={() => handleRemoveMedicationField(index)}
                                disabled={isMutating}
                              >
                                Remove
                              </Button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="flex flex-col gap-1.5 md:col-span-1">
                              <Label className="text-xs font-semibold text-slate-500">Medicine</Label>
                              <MedicineSelectCombobox
                                value={medItem.medicineId}
                                onValueChange={(id) => {
                                  const medicine = dispensableMedicines.find((m) => m._id === id);
                                  handleMedicationChange(index, {
                                    medicineId: id,
                                    sourceDispensedBase: undefined,
                                    ...singleKindDefaultsForMedicine(medicine),
                                  });
                                }}
                                medicines={dispensableMedicines}
                                disabled={isMutating}
                                placeholder="Select medicine…"
                                searchPlaceholder="Search name or barcode…"
                                triggerClassName="h-8 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                            </div>

                            <DispensingKindField
                              index={index}
                              medItem={medItem}
                              medicines={dispensableMedicines}
                              onMedicineChange={handleMedicationChange}
                            />
                          </div>

                          {(() => {
                            const medicine = dispensableMedicines.find(
                              (m) => m._id === medItem.medicineId,
                            );
                            const kind = medicine?.kinds?.find((k) => k._id === medItem.kindId);
                            const parts = medItem.quantityParts ?? [];
                            const partPreviews = parts.map((part) => {
                              const tierForSelect =
                                kind &&
                                isDispenseTierValid(kind.medicineType, part.dispenseTier)
                                  ? part.dispenseTier
                                  : kind
                                    ? defaultDispenseTier(kind.medicineType)
                                    : part.dispenseTier;
                              const rawAmt = parseTierAmountInput(part.tierAmount);
                              // For live preview/status, treat blank input as 0 so status updates immediately.
                              const normalizedAmount = rawAmt ?? 0;
                              const conv = kind
                                ? toBaseQuantity(kind, tierForSelect, normalizedAmount)
                                : null;
                              return { tierForSelect, rawAmt, normalizedAmount, conv };
                            });
                            const totalPreview = partPreviews.reduce<{
                              ok: boolean;
                              total: number;
                              error?: string;
                            }>(
                              (acc, part) => {
                                if (!acc.ok) return acc;
                                if (!part.conv) {
                                  return { ok: false, total: 0, error: "Select kind and amount" };
                                }
                                if (!part.conv.ok) {
                                  return { ok: false, total: 0, error: part.conv.error };
                                }
                                return { ok: true, total: acc.total + part.conv.base };
                              },
                              { ok: true, total: 0 },
                            );
                            const totalPillsBreakdown =
                              kind?.medicineType === "Pills"
                                ? partPreviews
                                    .filter(
                                      (part) =>
                                        part.tierForSelect !== "pill" && part.conv && part.conv.ok,
                                    )
                                    .map((part) => {
                                      const selected = tierLabelForDisplay(
                                        part.tierForSelect,
                                        part.normalizedAmount,
                                      );
                                      const pills = part.conv!.ok ? part.conv!.base : 0;
                                      return `${selected} (${pills} pills)`;
                                    })
                                    .join(" + ")
                                : "";
                            const remainingBaseBeforeEachPart: number[] = [];
                            let runningRemainingBase = kind?.quantity ?? 0;
                            for (const part of partPreviews) {
                              remainingBaseBeforeEachPart.push(runningRemainingBase);
                              if (part.conv?.ok) {
                                runningRemainingBase = runningRemainingBase - part.conv.base;
                              }
                            }
                            return (
                              <div className="space-y-4">
                                {parts.map((part, partIndex) => {
                                  const partPreview = partPreviews[partIndex];
                                  const remainingBaseBeforePart = remainingBaseBeforeEachPart[partIndex] ?? 0;
                                  const remainingInTier =
                                    kind
                                      ? convertBaseQuantityToTier(
                                          kind,
                                          partPreview.tierForSelect,
                                          remainingBaseBeforePart,
                                        )
                                      : null;
                                  return (
                                    <div
                                      key={partIndex}
                                      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_auto] gap-4 items-end"
                                    >
                                      <div className="flex flex-col gap-1.5">
                                        <Label className="text-xs font-semibold text-slate-500">
                                          Unit
                                        </Label>
                                        {kind ? (
                                          <Select
                                            value={partPreview.tierForSelect}
                                            onValueChange={(v) =>
                                              handleQuantityPartChange(index, partIndex, { dispenseTier: v })
                                            }
                                            disabled={isMutating}
                                          >
                                            <SelectTrigger className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg h-8">
                                              <SelectValue placeholder="Unit" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {dispenseTierOptions(kind.medicineType).map((opt) => (
                                                <SelectItem key={opt.value} value={opt.value}>
                                                  {opt.label}
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                        ) : (
                                          <div className="h-12 flex items-center px-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-sm text-slate-400">
                                            Select kind first
                                          </div>
                                        )}
                                      </div>
                                      <div className="flex flex-col gap-1.5">
                                        <Label className="text-xs font-semibold text-slate-500">
                                          Amount
                                        </Label>
                                        <Input
                                          type="text"
                                          inputMode="numeric"
                                          value={part.tierAmount}
                                          onChange={(e) =>
                                            handleQuantityPartChange(index, partIndex, {
                                              tierAmount: e.target.value,
                                            })
                                          }
                                          className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg"
                                          placeholder="0"
                                          disabled={isMutating}
                                        />
                                      </div>
                                      <div className="flex flex-col gap-1.5">
                                        <Label className="text-xs font-semibold text-slate-500">
                                          Status
                                        </Label>
                                        <div className="h-8 flex items-center text-xs text-slate-500 dark:text-slate-400">
                                          {kind && partPreview.conv?.ok ? (
                                            <span>
                                              {tierLabelForDisplay(partPreview.tierForSelect, partPreview.normalizedAmount)}
                                              {kind.medicineType === "Pills" &&
                                              partPreview.tierForSelect !== "pill"
                                                ? ` (${partPreview.conv.base} pills)`
                                                : ""}{" "}
                                              out of{" "}
                                              {kind.medicineType === "Pills"
                                                ? `${remainingBaseBeforePart} pills`
                                                : remainingInTier?.ok
                                                  ? tierLabelForDisplay(
                                                      partPreview.tierForSelect,
                                                      Math.max(0, Math.floor(remainingInTier.base)),
                                                    )
                                                  : `${remainingBaseBeforePart} ${baseUnitLabel(kind.medicineType)}`}{" "}
                                              (deducts {partPreview.conv.base}{" "}
                                              {baseUnitLabel(kind.medicineType)})
                                            </span>
                                          ) : kind && partPreview.conv && !partPreview.conv.ok ? (
                                            <span className="text-amber-600 dark:text-amber-500">
                                              {partPreview.conv.error}
                                            </span>
                                          ) : (
                                            <span className="text-slate-400">Set unit and amount for this row</span>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        {parts.length > 1 && (
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 text-red-500"
                                            onClick={() => handleRemoveQuantityPart(index, partIndex)}
                                            disabled={isMutating}
                                          >
                                            <X className="w-4 h-4" />
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                                <Button
                                  type="button"
                                  variant="outline"
                                  className="h-8 w-full"
                                  onClick={() => handleAddQuantityPart(index, kind?.medicineType)}
                                  disabled={isMutating}
                                >
                                  <Plus className="w-4 h-4 mr-2" />
                                  Add quantity line
                                </Button>
                                <div className="flex flex-col gap-1 text-sm text-slate-600 dark:text-slate-400 min-h-[3rem] justify-end">
                                  {kind && totalPreview.ok ? (
                                    <span>
                                      Total: {formatBaseQuantityWithModules(kind, totalPreview.total)} out of{" "}
                                      {formatBaseQuantityWithModules(kind, kind.quantity)}
                                      {kind.medicineType === "Pills"
                                        ? ` = ${totalPreview.total} pills, remaining ${kind.quantity - totalPreview.total} pills`
                                        : ""}
                                      {totalPillsBreakdown ? ` (${totalPillsBreakdown})` : ""}
                                    </span>
                                  ) : kind && !totalPreview.ok ? (
                                    <span className="text-amber-600 dark:text-amber-500">
                                      {totalPreview.error}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">Select kind and amount</span>
                                  )}
                                  {kind && isKindThresholdActive(kind) && (() => {
                                    const threshold = kind.warningThreshold as number;
                                    const unit = baseUnitLabel(kind.medicineType);
                                    const dispensedNow = totalPreview.ok ? totalPreview.total : 0;
                                    const projected = kind.quantity - dispensedNow;
                                    const currentlyBreached = kind.quantity <= threshold;
                                    const willBreach = !currentlyBreached && projected <= threshold;
                                    if (currentlyBreached) {
                                      return (
                                        <div className="flex flex-wrap items-center gap-2">
                                          <Badge variant="destructive" className="gap-1">
                                            <AlertTriangle className="w-3 h-3" />
                                            Threshold breached
                                          </Badge>
                                          <span className="text-xs text-red-700 dark:text-red-400">
                                            Stock {kind.quantity} {unit} ≤ threshold {threshold} {unit}
                                            {dispensedNow > 0
                                              ? ` · after dispense: ${projected} ${unit}`
                                              : ""}
                                          </span>
                                        </div>
                                      );
                                    }
                                    if (willBreach) {
                                      return (
                                        <div className="flex flex-wrap items-center gap-2">
                                          <Badge variant="orange" className="gap-1">
                                            <AlertTriangle className="w-3 h-3" />
                                            Will breach threshold
                                          </Badge>
                                          <span className="text-xs text-amber-700 dark:text-amber-400">
                                            After dispense: {projected} {unit} ≤ threshold {threshold} {unit}
                                          </span>
                                        </div>
                                      );
                                    }
                                    return (
                                      <span className="text-xs text-slate-500 dark:text-slate-400">
                                        Threshold: {threshold} {unit}
                                        {dispensedNow > 0
                                          ? ` · stock after dispense: ${projected} ${unit}`
                                          : ""}
                                      </span>
                                    );
                                  })()}
                                </div>
                              </div>
                            );
                          })()}

                          <Collapsible
                            defaultOpen={(medItem.remainingQuantityParts?.length ?? 0) > 0}
                            className="rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-white/60 dark:bg-slate-900/40"
                          >
                            <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 rounded-lg [&[data-state=open]>svg]:rotate-180">
                              <span>Remaining later (optional — does not deduct stock)</span>
                              <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
                            </CollapsibleTrigger>
                            <CollapsibleContent className="px-3 pb-3 pt-0 space-y-4">
                              {(() => {
                                const medicine = dispensableMedicines.find(
                                  (m) => m._id === medItem.medicineId,
                                );
                                const kind = medicine?.kinds?.find((k) => k._id === medItem.kindId);
                                const remParts = medItem.remainingQuantityParts ?? [];
                                const remPreviews = remParts.map((part) => {
                                  const tierForSelect =
                                    kind &&
                                    isDispenseTierValid(kind.medicineType, part.dispenseTier)
                                      ? part.dispenseTier
                                      : kind
                                        ? defaultDispenseTier(kind.medicineType)
                                        : part.dispenseTier;
                                  const rawAmt = parseTierAmountInput(part.tierAmount);
                                  const normalizedAmount = rawAmt ?? 0;
                                  const conv = kind
                                    ? toBaseQuantity(kind, tierForSelect, normalizedAmount)
                                    : null;
                                  return { tierForSelect, normalizedAmount, conv };
                                });
                                const remTotal = remPreviews.reduce<{
                                  ok: boolean;
                                  total: number;
                                  error?: string;
                                }>(
                                  (acc, part) => {
                                    if (!acc.ok) return acc;
                                    if (!part.conv) {
                                      return { ok: false, total: 0, error: "Select kind and amounts" };
                                    }
                                    if (!part.conv.ok) {
                                      return { ok: false, total: 0, error: part.conv.error };
                                    }
                                    return { ok: true, total: acc.total + part.conv.base };
                                  },
                                  { ok: true, total: 0 },
                                );
                                return (
                                  <>
                                    {remParts.length === 0 ? (
                                      <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
                                        No pending remainder. Use “Add pending line” if the patient should collect more later.
                                      </p>
                                    ) : (
                                      remParts.map((part, remIdx) => {
                                        const rp = remPreviews[remIdx];
                                        return (
                                          <div
                                            key={`rem-${remIdx}`}
                                            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_auto] gap-4 items-end"
                                          >
                                            <div className="flex flex-col gap-1.5">
                                              <Label className="text-xs font-semibold text-slate-500">
                                                Unit
                                              </Label>
                                              {kind ? (
                                                <Select
                                                  value={rp.tierForSelect}
                                                  onValueChange={(v) =>
                                                    handleRemainingPartChange(index, remIdx, {
                                                      dispenseTier: v,
                                                    })
                                                  }
                                                  disabled={isMutating}
                                                >
                                                  <SelectTrigger className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg h-8">
                                                    <SelectValue placeholder="Unit" />
                                                  </SelectTrigger>
                                                  <SelectContent>
                                                    {dispenseTierOptions(kind.medicineType).map((opt) => (
                                                      <SelectItem key={opt.value} value={opt.value}>
                                                        {opt.label}
                                                      </SelectItem>
                                                    ))}
                                                  </SelectContent>
                                                </Select>
                                              ) : (
                                                <div className="h-12 flex items-center px-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 text-sm text-slate-400">
                                                  Select kind first
                                                </div>
                                              )}
                                            </div>
                                            <div className="flex flex-col gap-1.5">
                                              <Label className="text-xs font-semibold text-slate-500">
                                                Amount
                                              </Label>
                                              <Input
                                                type="text"
                                                inputMode="numeric"
                                                value={part.tierAmount}
                                                onChange={(e) =>
                                                  handleRemainingPartChange(index, remIdx, {
                                                    tierAmount: e.target.value,
                                                  })
                                                }
                                                className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg"
                                                placeholder="0"
                                                disabled={isMutating}
                                              />
                                            </div>
                                            <div className="flex flex-col gap-1.5">
                                              <Label className="text-xs font-semibold text-slate-500">
                                                Status
                                              </Label>
                                              <div className="h-8 flex items-center text-xs text-amber-700 dark:text-amber-500">
                                                {kind && rp.conv?.ok ? (
                                                  <span>
                                                    Pending{" "}
                                                    {tierLabelForDisplay(rp.tierForSelect, rp.normalizedAmount)}
                                                    {kind.medicineType === "Pills" &&
                                                    rp.tierForSelect !== "pill"
                                                      ? ` (${rp.conv.base} pills)`
                                                      : ""}{" "}
                                                    — does not affect stock
                                                  </span>
                                                ) : kind && rp.conv && !rp.conv.ok ? (
                                                  <span className="text-amber-600">{rp.conv.error}</span>
                                                ) : (
                                                  <span className="text-slate-400">Set unit and amount</span>
                                                )}
                                              </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-red-500"
                                                onClick={() => handleRemoveRemainingPart(index, remIdx)}
                                                disabled={isMutating}
                                              >
                                                <X className="w-4 h-4" />
                                              </Button>
                                            </div>
                                          </div>
                                        );
                                      })
                                    )}
                                    <Button
                                      type="button"
                                      variant="outline"
                                      className="h-8 w-full border-dashed"
                                      onClick={() =>
                                        handleAddRemainingPart(index, kind?.medicineType)
                                      }
                                      disabled={isMutating}
                                    >
                                      <Plus className="w-4 h-4 mr-2" />
                                      Add pending line
                                    </Button>
                                    <div className="text-xs text-slate-600 dark:text-slate-400">
                                      {kind && remTotal.ok && remTotal.total > 0 ? (
                                        <span>
                                          Pending total:{" "}
                                          {formatBaseQuantityWithModules(kind, remTotal.total)} (informational
                                          only)
                                        </span>
                                      ) : kind && !remTotal.ok ? (
                                        <span className="text-amber-600">{remTotal.error}</span>
                                      ) : (
                                        <span className="text-slate-400">
                                          Pending remainder optional — never deducted until you dispense it later.
                                        </span>
                                      )}
                                    </div>
                                  </>
                                );
                              })()}
                            </CollapsibleContent>
                          </Collapsible>
                        </div>
                      ))}

                      <Button
                        type="button"
                        className="w-full h-11 bg-primary hover:bg-primary/90 text-white font-semibold shadow-md shadow-green-200/80 dark:shadow-emerald-950/40"
                        onClick={handleAddMedicationField}
                        disabled={isMutating}
                      >
                        <Plus className="w-4 h-4 mr-2 shrink-0" />
                        Add line
                      </Button>
                    </div>
                  </form>

                  <DrawerFooter className="p-6 bg-slate-50 dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex gap-4 w-full">
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1 h-12 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                        onClick={() => setIsDispenseDialogOpen(false)}
                        disabled={isMutating}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        form="dispense-form"
                        className="flex-1 h-12 bg-primary hover:bg-primary/90 text-white font-bold shadow-md shadow-green-200 text-base"
                        disabled={isMutating}
                      >
                        {editingPatientDispense ? "Update dispensing" : "Confirm dispense"}
                      </Button>
                    </div>
                  </DrawerFooter>
                </div>
              </DrawerContent>
            </Drawer>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable
            columns={dispensingColumns}
            data={tableRows}
            pageSize={DISPENSING_PAGE_SIZE}
            searchable
            onRowClick={(row) => openPatientInEditMode(String(row.patientId || ""))}
            isLoading={dispensingTableLoading}
            isRefreshing={dispensingTableRefreshing}
          />
        </CardContent>
      </Card>
    </div>
  );
}


