import React, { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Button } from "@ui/button";
import { Badge } from "@ui/badge";
import {
  Drawer,
  DrawerTrigger,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
  DrawerContent,
} from "@ui/drawer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui/select";
import { Input } from "@ui/input";
import { DatePickerInput } from "@ui/date-picker-input";
import { Label } from "@ui/label";
import { Checkbox } from "@ui/checkbox";
import { DataTable } from "@ui/data-table";
import { Loader2, Trash2, Plus, X, ChevronDown, ChevronRight, Pencil } from "lucide-react";
import { MedicineSelectCombobox } from "@ui/medicine-select-combobox";
import { toast } from "sonner";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import { apiFetch } from "../lib/api";
import {
  addKindApi,
  addMedicineApi,
  deleteKindApi,
  deleteMedicineApi,
  updateKindStockApi,
} from "../lib/pharmacyApi";
import { prefetchPharmacyMedicinesListPagesAhead, usePharmacyMedicinesListQuery } from "../lib/queries";
import type { CreateKindData, CreateMedicineData, Kind, Medicine, MedicineType } from "../lib/types/domain";

/** Max page size allowed by GET /pharmacy/medicines; list is filtered in the combobox only (no server search). */
const MEDICINE_PICKER_FETCH_LIMIT = 200;
const REQUEST_BARCODE_PREFIX = "PENDING-";

async function fetchMedicinesForPicker(): Promise<Medicine[]> {
  const params = new URLSearchParams();
  params.set("search", "");
  params.set("page", "1");
  params.set("limit", String(MEDICINE_PICKER_FETCH_LIMIT));
  const response = await apiFetch(`/api/v1/pharmacy/medicines?${params}`);
  if (!response.ok) throw new Error("Failed to fetch medicines");
  const payload = (await response.json()) as {
    data?: Medicine[] | { data?: Medicine[] };
  };
  if (Array.isArray(payload.data)) return payload.data;
  if (payload.data && Array.isArray((payload.data as { data?: Medicine[] }).data)) {
    return (payload.data as { data: Medicine[] }).data;
  }
  return [];
}

export function InventoryControl() {
  const queryClient = useQueryClient();
  const canEdit = useCanEdit();

  const [isAddMedicineOpen, setIsAddMedicineOpen] = useState(false);
  const [isAddKindOpen, setIsAddKindOpen] = useState(false);
  const [pickerMedicines, setPickerMedicines] = useState<Medicine[]>([]);
  const [pickerMedicinesLoading, setPickerMedicinesLoading] = useState(false);
  const [selectedMedicineForKind, setSelectedMedicineForKind] = useState<string | null>(null);
  const [stockDialog, setStockDialog] = useState<{ kindId: string; kindName: string; current: number } | null>(null);
  const [newStock, setNewStock] = useState("");
  const [isMutating, setIsMutating] = useState(false);
  const [expandedMedicineIds, setExpandedMedicineIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const pageSize = 10;

  const medicinesQuery = usePharmacyMedicinesListQuery({
    search: searchTerm,
    page: currentPage,
    limit: pageSize,
  });
  const medicines = medicinesQuery.data?.data ?? [];
  const medicinesPagination = medicinesQuery.data?.pagination ?? {
    total: 0,
    page: currentPage,
    limit: pageSize,
    pages: 1,
  };
  const inventoryTableLoading = medicinesQuery.isLoading;
  const inventoryTableRefreshing =
    medicinesQuery.isFetching && !medicinesQuery.isLoading && Boolean(medicinesQuery.data);

  useEffect(() => {
    const totalPages = medicinesPagination.pages ?? 0;
    if (totalPages <= 0) return;
    prefetchPharmacyMedicinesListPagesAhead(queryClient, {
      currentPage,
      totalPages,
      limit: pageSize,
      search: searchTerm,
    });
  }, [currentPage, medicinesPagination.pages, pageSize, queryClient, searchTerm]);

  const invalidatePharmacyMedicines = () => {
    void queryClient.invalidateQueries({ queryKey: ["pharmacy", "medicines"] });
  };

  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [medicineEditForm, setMedicineEditForm] = useState({ name: "", barcode: "" });
  const [medicineMovements, setMedicineMovements] = useState<Array<{
    _id: string;
    kindName?: string;
    direction: "IN" | "OUT" | "ADJUSTMENT";
    quantity: number;
    reason?: string;
    createdAt: string;
    referenceType?: string;
    patientName?: string;
    patientCode?: string;
  }>>([]);
  const [medicineMovementsLoading, setMedicineMovementsLoading] = useState(false);

  const [editingKind, setEditingKind] = useState<(Kind & { medicineName?: string }) | null>(null);
  const [kindEditForm, setKindEditForm] = useState({
    kindName: "",
    expirationDate: "",
    freeSample: false,
    warningThreshold: "",
    pillsPerStrip: "",
    stripsPerBox: "",
    sachetsPerBox: "",
  });
  const [kindThresholdActive, setKindThresholdActive] = useState(true);
  const [kindMovements, setKindMovements] = useState<Array<{
    _id: string;
    direction: "IN" | "OUT" | "ADJUSTMENT";
    quantity: number;
    reason?: string;
    createdAt: string;
    referenceType?: string;
    patientName?: string;
    patientCode?: string;
  }>>([]);
  const [kindMovementsLoading, setKindMovementsLoading] = useState(false);

  const listedMedicines = useMemo(
    () => medicines.filter((medicine) => !String(medicine.barcode || "").startsWith(REQUEST_BARCODE_PREFIX)),
    [medicines]
  );

  const [medicineForm, setMedicineForm] = useState<CreateMedicineData>({
    barcode: "",
    name: "",
    kinds: [],
  });

  const [kindForm, setKindForm] = useState<CreateKindData>({
    kindName: "",
    medicineType: "Pills",
    expirationDate: "",
    quantity: 0,
    warningThreshold: undefined,
    freeSample: false,
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  useEffect(() => {
    if (!isAddKindOpen) return;
    let cancelled = false;
    setPickerMedicinesLoading(true);
    fetchMedicinesForPicker()
      .then((list) => {
        if (!cancelled) setPickerMedicines(list);
      })
      .catch(() => {
        if (!cancelled) {
          setPickerMedicines([]);
          toast.error("Could not load medicines for selection");
        }
      })
      .finally(() => {
        if (!cancelled) setPickerMedicinesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAddKindOpen]);

  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medicineForm.barcode.trim() || !medicineForm.name.trim()) {
      toast.error("Barcode and medicine name are required");
      return;
    }
    if (medicineForm.kinds.length === 0) {
      toast.error("At least one kind must be added");
      return;
    }
    setIsMutating(true);
    try {
      await runWithToast(() => addMedicineApi(medicineForm), {
        loading: "Adding medicine...",
        success: "Medicine added with kinds",
        error: "Failed to add medicine",
      });
      setIsAddMedicineOpen(false);
      setMedicineForm({
        barcode: "",
        name: "",
        kinds: [],
      });
      invalidatePharmacyMedicines();
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const addKindToForm = () => {
    if (!kindForm.kindName.trim()) {
      toast.error("Kind name is required");
      return;
    }
    if (!kindForm.expirationDate) {
      toast.error("Expiration date is required");
      return;
    }
    if (kindForm.warningThreshold !== -1) {
      if (
        kindForm.warningThreshold === undefined ||
        kindForm.warningThreshold === null ||
        kindForm.warningThreshold <= 0
      ) {
        toast.error("Set a valid threshold or disable threshold monitoring");
        return;
      }
    }
    if ((kindForm.quantity ?? 0) <= 0) {
      toast.error("Quantity must be greater than 0");
      return;
    }
    // Validate type-specific fields
    if (kindForm.medicineType === "Pills") {
      if (!kindForm.pillsPerStrip || !kindForm.stripsPerBox) {
        toast.error("Pills require pillsPerStrip and stripsPerBox");
        return;
      }
    } else if (kindForm.medicineType === "Effervescent") {
      if (!kindForm.sachetsPerBox) {
        toast.error("Effervescent requires sachetsPerBox");
        return;
      }
    }

    setMedicineForm({
      ...medicineForm,
      kinds: [...medicineForm.kinds, { ...kindForm }],
    });
    setKindForm({
      kindName: "",
      medicineType: "Pills",
      expirationDate: "",
      quantity: 0,
      warningThreshold: undefined,
      freeSample: false,
    });
    toast.success("Kind added to form");
  };

  const removeKindFromForm = (index: number) => {
    setMedicineForm({
      ...medicineForm,
      kinds: medicineForm.kinds.filter((_, i) => i !== index),
    });
  };

  const handleAddKindToExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMedicineForKind) {
      toast.error("Select a medicine");
      return;
    }
    if (!kindForm.kindName.trim()) {
      toast.error("Kind name is required");
      return;
    }
    if (!kindForm.expirationDate) {
      toast.error("Expiration date is required");
      return;
    }
    if (kindForm.warningThreshold !== -1) {
      if (
        kindForm.warningThreshold === undefined ||
        kindForm.warningThreshold === null ||
        kindForm.warningThreshold <= 0
      ) {
        toast.error("Set a valid threshold or disable threshold monitoring");
        return;
      }
    }
    if (kindForm.medicineType === "Pills") {
      if (!kindForm.pillsPerStrip || !kindForm.stripsPerBox) {
        toast.error("Pills require pillsPerStrip and stripsPerBox");
        return;
      }
    } else if (kindForm.medicineType === "Effervescent") {
      if (!kindForm.sachetsPerBox) {
        toast.error("Effervescent requires sachetsPerBox");
        return;
      }
    }

    setIsMutating(true);
    try {
      await runWithToast(
        () => addKindApi(selectedMedicineForKind, kindForm),
        {
          loading: "Adding kind...",
          success: "Kind added to medicine",
          error: "Failed to add kind",
        }
      );
      setIsAddKindOpen(false);
      setSelectedMedicineForKind(null);
      setKindForm({
        kindName: "",
        medicineType: "Pills",
        expirationDate: "",
        quantity: 0,
        warningThreshold: undefined,
        freeSample: false,
      });
      invalidatePharmacyMedicines();
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const applyStockUpdate = async () => {
    if (!stockDialog) return;
    const n = parseInt(newStock, 10);
    if (Number.isNaN(n) || n < 0) {
      toast.error("Invalid stock value");
      return;
    }
    setIsMutating(true);
    try {
      await runWithToast(
        () => updateKindStockApi(stockDialog.kindId, n),
        {
          loading: "Updating stock...",
          success: "Stock updated",
          error: "Failed to update stock",
        }
      );
      setStockDialog(null);
      setNewStock("");
      invalidatePharmacyMedicines();
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteKind = async (kind: Kind, medicineName: string) => {
    if (!confirm(`Delete "${kind.kindName}" from ${medicineName}?`)) return;
    setIsMutating(true);
    try {
      await runWithToast(() => deleteKindApi(kind._id), {
        loading: "Deleting kind...",
        success: "Kind removed",
        error: "Failed to delete kind",
      });
      invalidatePharmacyMedicines();
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteMedicine = async (m: Medicine) => {
    if (!confirm(`Delete "${m.name}" and all its kinds?`)) return;
    setIsMutating(true);
    try {
      await runWithToast(() => deleteMedicineApi(m._id), {
        loading: "Deleting medicine...",
        success: "Medicine removed",
        error: "Failed to delete medicine",
      });
      invalidatePharmacyMedicines();
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const fetchMedicineTransactions = async (medicineId: string) => {
    setMedicineMovementsLoading(true);
    try {
      const response = await apiFetch(
        `/api/v1/pharmacy/stock/movements?medicineId=${encodeURIComponent(medicineId)}&limit=50`
      );
      if (!response.ok) throw new Error("Failed to fetch medicine transactions");
      const json = await response.json();
      setMedicineMovements(Array.isArray(json.data) ? json.data : []);
    } catch {
      setMedicineMovements([]);
      toast.error("Failed to load medicine transactions");
    } finally {
      setMedicineMovementsLoading(false);
    }
  };

  const fetchKindTransactions = async (kindId: string) => {
    setKindMovementsLoading(true);
    try {
      const response = await apiFetch(
        `/api/v1/pharmacy/stock/movements?kindId=${encodeURIComponent(kindId)}&limit=50`
      );
      if (!response.ok) throw new Error("Failed to fetch kind transactions");
      const json = await response.json();
      setKindMovements(Array.isArray(json.data) ? json.data : []);
    } catch {
      setKindMovements([]);
      toast.error("Failed to load kind transactions");
    } finally {
      setKindMovementsLoading(false);
    }
  };

  const openMedicineEditor = (medicine: Medicine) => {
    if (!canEdit) return;
    setEditingMedicine(medicine);
    setMedicineEditForm({
      name: medicine.name ?? "",
      barcode: medicine.barcode ?? "",
    });
    void fetchMedicineTransactions(medicine._id);
  };

  const openKindEditor = (kind: Kind, medicineName: string) => {
    if (!canEdit) return;
    setEditingKind({ ...kind, medicineName });
    setKindEditForm({
      kindName: kind.kindName ?? "",
      expirationDate: kind.expirationDate ?? "",
      freeSample: Boolean(kind.freeSample),
      warningThreshold:
        kind.warningThreshold !== undefined &&
        kind.warningThreshold !== null &&
        kind.warningThreshold !== -1
          ? String(kind.warningThreshold)
          : "",
      pillsPerStrip: kind.pillsPerStrip !== undefined && kind.pillsPerStrip !== null ? String(kind.pillsPerStrip) : "",
      stripsPerBox: kind.stripsPerBox !== undefined && kind.stripsPerBox !== null ? String(kind.stripsPerBox) : "",
      sachetsPerBox: kind.sachetsPerBox !== undefined && kind.sachetsPerBox !== null ? String(kind.sachetsPerBox) : "",
    });
    setKindThresholdActive(
      kind.warningThreshold !== undefined &&
        kind.warningThreshold !== null &&
        kind.warningThreshold !== -1
    );
    void fetchKindTransactions(kind._id);
  };

  const handleSaveMedicineEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMedicine) return;
    const payload = {
      name: medicineEditForm.name.trim(),
      barcode: medicineEditForm.barcode.trim(),
    };
    if (!payload.name || !payload.barcode) {
      toast.error("Name and barcode are required");
      return;
    }
    setIsMutating(true);
    try {
      await runWithToast(
        async () => {
          const response = await apiFetch(`/api/v1/pharmacy/medicines/${editingMedicine._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (!response.ok) {
            const json = await response.json().catch(() => ({}));
            throw new Error(json?.message || "Failed to update medicine");
          }
        },
        {
          loading: "Updating medicine...",
          success: "Medicine updated",
          error: (err) => (err instanceof Error ? err.message : "Failed to update medicine"),
        }
      );
      invalidatePharmacyMedicines();
      void fetchMedicineTransactions(editingMedicine._id);
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleSaveKindEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKind) return;
    const warningThreshold = kindThresholdActive
      ? Number(kindEditForm.warningThreshold)
      : -1;
    const pillsPerStrip =
      kindEditForm.pillsPerStrip.trim() === "" ? null : Number(kindEditForm.pillsPerStrip);
    const stripsPerBox =
      kindEditForm.stripsPerBox.trim() === "" ? null : Number(kindEditForm.stripsPerBox);
    const sachetsPerBox =
      kindEditForm.sachetsPerBox.trim() === "" ? null : Number(kindEditForm.sachetsPerBox);

    if (!kindEditForm.kindName.trim()) {
      toast.error("Kind name is required");
      return;
    }
    if (!kindEditForm.expirationDate) {
      toast.error("Expiration date is required");
      return;
    }
    if (kindThresholdActive && (!Number.isFinite(warningThreshold) || warningThreshold <= 0)) {
      toast.error("Set a valid threshold or disable threshold monitoring");
      return;
    }

    const payload = {
      kindName: kindEditForm.kindName.trim(),
      expirationDate: kindEditForm.expirationDate,
      freeSample: kindEditForm.freeSample,
      warningThreshold,
      pillsPerStrip,
      stripsPerBox,
      sachetsPerBox,
    };

    setIsMutating(true);
    try {
      await runWithToast(
        async () => {
          const response = await apiFetch(`/api/v1/pharmacy/kinds/${editingKind._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (!response.ok) {
            const json = await response.json().catch(() => ({}));
            throw new Error(json?.message || "Failed to update kind");
          }
        },
        {
          loading: "Updating kind...",
          success: "Kind updated",
          error: (err) => (err instanceof Error ? err.message : "Failed to update kind"),
        }
      );
      invalidatePharmacyMedicines();
      void fetchKindTransactions(editingKind._id);
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const getMedicineTypeColor = (type: MedicineType) => {
    switch (type) {
      case "Pills":
        return "bg-blue-100 text-blue-800";
      case "Effervescent":
        return "bg-purple-100 text-purple-800";
      case "Syrup":
        return "bg-amber-100 text-amber-800";
      default:
        return "bg-slate-100 text-slate-800";
    }
  };

  const getKindTypeSpecificInfo = (kind: Kind) => {
    switch (kind.medicineType) {
      case "Pills":
        return `${kind.pillsPerStrip} pills/strip, ${kind.stripsPerBox} strips/box`;
      case "Effervescent":
        return `${kind.sachetsPerBox} sachets/box`;
      case "Syrup":
        return "Liquid formulation";
      default:
        return "";
    }
  };

  const inventoryColumns = [
      {
        key: "expand",
        header: "",
        sortable: false,
        filterable: false,
        width: "w-10",
        render: (_value: unknown, row: Medicine) =>
          expandedMedicineIds.has(row._id) ? (
            <ChevronDown className="w-4 h-4 text-slate-600" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-600" />
          ),
      },
      { key: "name", header: "Medicine Name", width: "w-56" },
      { key: "barcode", header: "Barcode", width: "w-48" },
      {
        key: "kindsCount",
        header: "Kinds",
        width: "w-28",
        render: (_v: unknown, row: Medicine) => row.kinds?.length ?? 0,
      },
      ...(canEdit
        ? [
            {
              key: "actions",
              header: "Actions",
              sortable: false,
              filterable: false,
              width: "w-28",
              render: (_v: unknown, row: Medicine) => (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      openMedicineEditor(row);
                    }}
                    disabled={isMutating}
                    aria-label="Edit medicine"
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-600"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteMedicine(row);
                    }}
                    disabled={isMutating}
                    aria-label="Delete medicine"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ),
            },
          ]
        : []),
    ];

  const toggleMedicineExpand = (row: Medicine) => {
    setExpandedMedicineIds((prev) => {
      const next = new Set(prev);
      if (next.has(row._id)) next.delete(row._id);
      else next.add(row._id);
      return next;
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Card className="border-slate-100 shadow-sm overflow-hidden">
        <CardHeader className="bg-white border-b border-slate-100 px-6 py-5 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-xl font-bold text-slate-900">
              Inventory Control
            </CardTitle>
            <p className="text-sm text-slate-500 mt-1">
              Manage medicines and their variants (kinds)
            </p>
          </div>
          {canEdit && (
            <div className="flex gap-2">
              <Drawer direction="bottom" open={isAddMedicineOpen} onOpenChange={setIsAddMedicineOpen}>
                <DrawerTrigger asChild>
                  <Button className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200">
                    <Plus className="w-4 h-4 mr-2" />
                    Add Medicine
                  </Button>
                </DrawerTrigger>
                <DrawerContent fullscreen className="p-0 gap-0 bg-white dark:bg-slate-900">
                  <div className="w-full h-full overflow-hidden flex flex-col bg-white dark:bg-slate-900">
                  <DrawerHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <DrawerTitle>Add Medicine with Kinds</DrawerTitle>
                        <DrawerDescription>
                          Create a new medicine and add at least one variant.
                        </DrawerDescription>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => setIsAddMedicineOpen(false)}>
                        <X className="w-5 h-5" />
                      </Button>
                    </div>
                  </DrawerHeader>
                  <form onSubmit={handleAddMedicine} className="flex flex-col flex-1 min-h-0">
                    <div className="space-y-4 p-4 md:p-6 overflow-y-auto flex-1">
                    <div>
                      <Label className="mb-2 block">Barcode (Unique)</Label>
                      <Input
                        value={medicineForm.barcode}
                        onChange={(e) =>
                          setMedicineForm({ ...medicineForm, barcode: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block">Medicine Name</Label>
                      <Input
                        value={medicineForm.name}
                        onChange={(e) =>
                          setMedicineForm({ ...medicineForm, name: e.target.value })
                        }
                        required
                      />
                    </div>

                    <div className="border-t pt-4">
                      <h4 className="font-semibold text-sm mb-3">Add Kinds</h4>
                      <div className="space-y-3">
                        <div>
                          <Label className="mb-2 block">Kind Name</Label>
                          <Input
                            value={kindForm.kindName}
                            onChange={(e) =>
                              setKindForm({ ...kindForm, kindName: e.target.value })
                            }
                            placeholder="e.g., 500mg"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label className="mb-2 block">Type</Label>
                            <Select
                              value={kindForm.medicineType}
                              onValueChange={(v) =>
                                setKindForm({ ...kindForm, medicineType: v as MedicineType })
                              }
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Pills">Pills</SelectItem>
                                <SelectItem value="Effervescent">Effervescent</SelectItem>
                                <SelectItem value="Syrup">Syrup</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <Label className="mb-2 block">Initial quantity</Label>
                            <Input
                              type="number"
                              value={kindForm.quantity}
                              onChange={(e) =>
                                setKindForm({ ...kindForm, quantity: Number(e.target.value) })
                              }
                            />
                          </div>
                        </div>
                        <div>
                          <Label className="mb-2 block">Expiration date</Label>
                          <DatePickerInput
                            value={kindForm.expirationDate}
                            onChange={(value) =>
                              setKindForm({ ...kindForm, expirationDate: value })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id="add-medicine-threshold-active"
                              checked={kindForm.warningThreshold !== -1}
                              onCheckedChange={(checked) =>
                                setKindForm({
                                  ...kindForm,
                                  warningThreshold: checked ? undefined : -1,
                                })
                              }
                            />
                            <Label htmlFor="add-medicine-threshold-active">Threshold active</Label>
                          </div>
                          <div>
                            <Label className="mb-2 block">Warning Threshold</Label>
                            <Input
                              type="number"
                              value={kindForm.warningThreshold === -1 ? "" : kindForm.warningThreshold ?? ""}
                              onChange={(e) =>
                                setKindForm({
                                  ...kindForm,
                                  warningThreshold:
                                    e.target.value.trim() === ""
                                      ? undefined
                                      : Number(e.target.value),
                                })
                              }
                              disabled={kindForm.warningThreshold === -1}
                              placeholder={kindForm.warningThreshold === -1 ? "Disabled" : "Enter threshold"}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id="add-medicine-free-sample"
                            checked={!!kindForm.freeSample}
                            onCheckedChange={(checked) =>
                              setKindForm({ ...kindForm, freeSample: Boolean(checked) })
                            }
                          />
                          <Label htmlFor="add-medicine-free-sample" className="dark:text-slate-100">
                            Free sample
                          </Label>
                        </div>

                        {kindForm.medicineType === "Pills" && (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <Label className="mb-2 block">Pills per Strip</Label>
                              <Input
                                type="number"
                                value={kindForm.pillsPerStrip || ""}
                                onChange={(e) =>
                                  setKindForm({ ...kindForm, pillsPerStrip: Number(e.target.value) || undefined })
                                }
                              />
                            </div>
                            <div>
                              <Label className="mb-2 block">Strips per Box</Label>
                              <Input
                                type="number"
                                value={kindForm.stripsPerBox || ""}
                                onChange={(e) =>
                                  setKindForm({ ...kindForm, stripsPerBox: Number(e.target.value) || undefined })
                                }
                              />
                            </div>
                          </div>
                        )}

                        {kindForm.medicineType === "Effervescent" && (
                          <div>
                            <Label className="mb-2 block">Sachets per Box</Label>
                            <Input
                              type="number"
                              value={kindForm.sachetsPerBox || ""}
                              onChange={(e) =>
                                setKindForm({ ...kindForm, sachetsPerBox: Number(e.target.value) || undefined })
                              }
                            />
                          </div>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={addKindToForm}
                        >
                          Add Kind to Form
                        </Button>
                      </div>
                    </div>

                    {medicineForm.kinds.length > 0 && (
                      <div className="border-t pt-4">
                        <h4 className="font-semibold text-sm mb-2">Kinds to Add</h4>
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                          {medicineForm.kinds.map((k, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between bg-slate-50 p-2 rounded"
                            >
                              <div className="flex-1">
                                <p className="font-medium text-sm">{k.kindName}</p>
                                <p className="text-xs text-slate-500">
                                  <Badge className={`${getMedicineTypeColor(k.medicineType)} mr-1`}>
                                    {k.medicineType}
                                  </Badge>
                                  Exp: {k.expirationDate || "—"} ·{" "}
                                  Initial qty: {k.quantity}
                                </p>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removeKindFromForm(idx)}
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    </div>

                    <DrawerFooter className="gap-2 sm:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsAddMedicineOpen(false)}
                        disabled={isMutating}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={isMutating || medicineForm.kinds.length === 0}>
                        Save
                      </Button>
                    </DrawerFooter>
                  </form>
                  </div>
                </DrawerContent>
              </Drawer>

              <Drawer
                direction="bottom"
                open={isAddKindOpen}
                onOpenChange={(open) => {
                  setIsAddKindOpen(open);
                  if (!open) {
                    setSelectedMedicineForKind(null);
                  }
                }}
              >
                <DrawerTrigger asChild>
                  <Button variant="outline">Add Kind to Existing</Button>
                </DrawerTrigger>
                <DrawerContent fullscreen className="p-0 gap-0 bg-white dark:bg-slate-900">
                  <div className="w-full h-full overflow-hidden flex flex-col bg-white dark:bg-slate-900">
                  <DrawerHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <DrawerTitle>Add Kind to Existing Medicine</DrawerTitle>
                        <DrawerDescription>
                          Select a medicine, then add a new kind with stock details.
                        </DrawerDescription>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => setIsAddKindOpen(false)}>
                        <X className="w-5 h-5" />
                      </Button>
                    </div>
                  </DrawerHeader>
                  <form onSubmit={handleAddKindToExisting} className="flex flex-col flex-1 min-h-0">
                    <div className="space-y-4 p-4 md:p-6 overflow-y-auto flex-1">
                    <div className="flex flex-col gap-2">
                      <Label className="mb-0 block">Select Medicine</Label>
                      <MedicineSelectCombobox
                        value={selectedMedicineForKind ?? ""}
                        onValueChange={(id) => setSelectedMedicineForKind(id || null)}
                        medicines={pickerMedicines}
                        disabled={isMutating || pickerMedicinesLoading}
                        placeholder={
                          pickerMedicinesLoading ? "Loading medicines…" : "Choose a medicine…"
                        }
                        searchPlaceholder="Search name or barcode…"
                        triggerClassName="h-11 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block">Kind Name</Label>
                      <Input
                        value={kindForm.kindName}
                        onChange={(e) =>
                          setKindForm({ ...kindForm, kindName: e.target.value })
                        }
                        placeholder="e.g., 500mg"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="mb-2 block">Type</Label>
                        <Select
                          value={kindForm.medicineType}
                          onValueChange={(v) =>
                            setKindForm({ ...kindForm, medicineType: v as MedicineType })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Pills">Pills</SelectItem>
                            <SelectItem value="Effervescent">Effervescent</SelectItem>
                            <SelectItem value="Syrup">Syrup</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <Label className="mb-2 block">Initial quantity</Label>
                      <Input
                        type="number"
                        value={kindForm.quantity}
                        onChange={(e) =>
                          setKindForm({ ...kindForm, quantity: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block">Expiration date</Label>
                      <DatePickerInput
                        value={kindForm.expirationDate}
                        onChange={(value) =>
                          setKindForm({ ...kindForm, expirationDate: value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="add-existing-threshold-active"
                          checked={kindForm.warningThreshold !== -1}
                          onCheckedChange={(checked) =>
                            setKindForm({
                              ...kindForm,
                              warningThreshold: checked ? undefined : -1,
                            })
                          }
                        />
                        <Label htmlFor="add-existing-threshold-active">Threshold active</Label>
                      </div>
                      <div>
                        <Label className="mb-2 block">Warning Threshold</Label>
                        <Input
                          type="number"
                          value={kindForm.warningThreshold === -1 ? "" : kindForm.warningThreshold ?? ""}
                          onChange={(e) =>
                            setKindForm({
                              ...kindForm,
                              warningThreshold:
                                e.target.value.trim() === ""
                                  ? undefined
                                  : Number(e.target.value),
                            })
                          }
                          disabled={kindForm.warningThreshold === -1}
                          placeholder={kindForm.warningThreshold === -1 ? "Disabled" : "Enter threshold"}
                        />
                      </div>
                    </div>

                    {kindForm.medicineType === "Pills" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label className="mb-2 block">Pills per Strip</Label>
                          <Input
                            type="number"
                            value={kindForm.pillsPerStrip || ""}
                            onChange={(e) =>
                              setKindForm({ ...kindForm, pillsPerStrip: Number(e.target.value) || undefined })
                            }
                          />
                        </div>
                        <div>
                          <Label className="mb-2 block">Strips per Box</Label>
                          <Input
                            type="number"
                            value={kindForm.stripsPerBox || ""}
                            onChange={(e) =>
                              setKindForm({ ...kindForm, stripsPerBox: Number(e.target.value) || undefined })
                            }
                          />
                        </div>
                      </div>
                    )}

                    {kindForm.medicineType === "Effervescent" && (
                      <div>
                        <Label className="mb-2 block">Sachets per Box</Label>
                        <Input
                          type="number"
                          value={kindForm.sachetsPerBox || ""}
                          onChange={(e) =>
                            setKindForm({ ...kindForm, sachetsPerBox: Number(e.target.value) || undefined })
                          }
                        />
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="add-existing-free-sample"
                        checked={!!kindForm.freeSample}
                        onCheckedChange={(checked) =>
                          setKindForm({ ...kindForm, freeSample: Boolean(checked) })
                        }
                      />
                      <Label htmlFor="add-existing-free-sample" className="dark:text-slate-100">
                        Free sample
                      </Label>
                    </div>
                    </div>

                    <DrawerFooter className="gap-2 sm:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsAddKindOpen(false)}
                        disabled={isMutating}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={isMutating}>
                        Add Kind
                      </Button>
                    </DrawerFooter>
                  </form>
                  </div>
                </DrawerContent>
              </Drawer>
            </div>
          )}
        </CardHeader>
        <CardContent className="p-6">
            <DataTable
              data={listedMedicines}
              columns={inventoryColumns}
              pageSize={pageSize}
              manualPagination
              currentPage={currentPage}
              totalPages={medicinesPagination.pages || 1}
              totalItems={medicinesPagination.total || listedMedicines.length}
              onPageChange={setCurrentPage}
              rowKey="_id"
              searchPlaceholder="Search medicines, barcode, and kinds..."
              searchValue={searchTerm}
              onSearchChange={setSearchTerm}
              isLoading={inventoryTableLoading}
              isRefreshing={inventoryTableRefreshing}
              expandToggleColumnKey="expand"
              onToggleRowExpanded={toggleMedicineExpand}
              isRowExpanded={(row) => expandedMedicineIds.has(row._id)}
              onRowClick={(row) => toggleMedicineExpand(row as Medicine)}
              renderSubRow={(medicine: Medicine) =>
                medicine.kinds && medicine.kinds.length > 0 ? (
                  <div className="space-y-2 py-1 animate-in fade-in-50 slide-in-from-top-1 duration-200">
                    {medicine.kinds.map((kind) => (
                      <div
                        key={kind._id}
                        className="bg-white rounded border border-slate-200 p-3 flex items-center justify-between"
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <button
                              type="button"
                              className="font-medium text-sm text-slate-900 hover:underline"
                              onClick={() => openKindEditor(kind, medicine.name)}
                            >
                              {kind.kindName}
                            </button>
                            <Badge className={getMedicineTypeColor(kind.medicineType)}>
                              {kind.medicineType}
                            </Badge>
                            {kind.freeSample ? (
                              <Badge
                                variant="outline"
                                className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/40 dark:border-emerald-700 dark:text-emerald-100"
                              >
                                Free sample
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-slate-500">{getKindTypeSpecificInfo(kind)}</p>
                          <p className="text-xs text-slate-500 mt-1">
                            Exp: {kind.expirationDate || "—"}
                          </p>
                          <p className="text-xs text-slate-600 mt-1">
                            Stock: <span className="font-semibold">{kind.quantity}</span>
                          </p>
                        </div>
                        {canEdit && (
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openKindEditor(kind, medicine.name)}
                              disabled={isMutating}
                            >
                              <Pencil className="w-3 h-3 mr-1" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setStockDialog({
                                  kindId: kind._id,
                                  kindName: kind.kindName,
                                  current: kind.quantity,
                                });
                                setNewStock(String(kind.quantity));
                              }}
                              disabled={isMutating}
                            >
                              Adjust
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-red-600"
                              onClick={() => handleDeleteKind(kind, medicine.name)}
                              disabled={isMutating}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400 italic py-1">No kinds added yet</p>
                )
              }
            />
        </CardContent>
      </Card>

      {canEdit && (
        <Drawer direction="bottom" open={!!stockDialog} onOpenChange={() => setStockDialog(null)}>
          <DrawerContent fullscreen className="p-0 gap-0 overflow-y-auto bg-white dark:bg-slate-900">
            <DrawerHeader>
              <div className="flex items-center justify-between">
                <div>
                  <DrawerTitle>Adjust Stock — {stockDialog?.kindName}</DrawerTitle>
                  <DrawerDescription>Current: {stockDialog?.current}</DrawerDescription>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setStockDialog(null)}>
                  <X className="w-5 h-5" />
                </Button>
              </div>
            </DrawerHeader>
            <div className="p-4 md:p-6 bg-white dark:bg-slate-900">
              <Label className="mb-2 block">New quantity</Label>
              <Input
                type="number"
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                min="0"
              />
            </div>
            <DrawerFooter>
              <Button
                variant="outline"
                onClick={() => setStockDialog(null)}
                disabled={isMutating}
              >
                Cancel
              </Button>
              <Button onClick={applyStockUpdate} disabled={isMutating}>
                Save
              </Button>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      )}

      {canEdit && (
        <Drawer direction="bottom" open={!!editingMedicine} onOpenChange={(open) => !open && setEditingMedicine(null)}>
          <DrawerContent fullscreen className="p-0 gap-0 bg-white dark:bg-slate-900">
            <div className="w-full h-full overflow-hidden flex flex-col bg-white dark:bg-slate-900">
              <DrawerHeader className="border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <DrawerTitle>Edit Medicine</DrawerTitle>
                    <DrawerDescription>
                      Update medicine details and review transactions.
                    </DrawerDescription>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setEditingMedicine(null)}>
                    <X className="w-5 h-5" />
                  </Button>
                </div>
              </DrawerHeader>
              <form id="edit-medicine-form" onSubmit={handleSaveMedicineEdit} className="p-4 md:p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="mb-2 block">Medicine Name</Label>
                    <Input
                      value={medicineEditForm.name}
                      onChange={(e) => setMedicineEditForm((s) => ({ ...s, name: e.target.value }))}
                      required
                    />
                  </div>
                  <div>
                    <Label className="mb-2 block">Barcode</Label>
                    <Input
                      value={medicineEditForm.barcode}
                      onChange={(e) => setMedicineEditForm((s) => ({ ...s, barcode: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold mb-2">Transactions (Added / Dispensed)</h4>
                  <div className="border rounded-md overflow-auto max-h-[45vh]">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-left">Created At</th>
                          <th className="px-3 py-2 text-left">Kind</th>
                          <th className="px-3 py-2 text-left">Patient</th>
                          <th className="px-3 py-2 text-left">Direction</th>
                          <th className="px-3 py-2 text-left">Quantity</th>
                          <th className="px-3 py-2 text-left">Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {medicineMovementsLoading ? (
                          <tr>
                            <td colSpan={6} className="px-3 py-3 text-slate-500">Loading transactions...</td>
                          </tr>
                        ) : medicineMovements.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-3 py-3 text-slate-500">No transactions found</td>
                          </tr>
                        ) : (
                          medicineMovements.map((m) => (
                            <tr key={m._id} className="border-t">
                              <td className="px-3 py-2">{new Date(m.createdAt).toLocaleString()}</td>
                              <td className="px-3 py-2">{m.kindName || "—"}</td>
                              <td className="px-3 py-2">{m.patientCode || m.patientName ? `${m.patientCode ?? "—"} ${m.patientName ? `· ${m.patientName}` : ""}` : "—"}</td>
                              <td className="px-3 py-2">{m.direction}</td>
                              <td className="px-3 py-2">{m.direction === "OUT" ? `-${m.quantity}` : `+${m.quantity}`}</td>
                              <td className="px-3 py-2">{m.reason || m.referenceType || "—"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </form>
              <DrawerFooter className="border-t border-slate-100">
                <Button variant="outline" onClick={() => setEditingMedicine(null)} disabled={isMutating}>
                  Cancel
                </Button>
                <Button type="submit" form="edit-medicine-form" disabled={isMutating}>
                  Save
                </Button>
              </DrawerFooter>
            </div>
          </DrawerContent>
        </Drawer>
      )}

      {canEdit && (
        <Drawer direction="bottom" open={!!editingKind} onOpenChange={(open) => !open && setEditingKind(null)}>
          <DrawerContent fullscreen className="p-0 gap-0 bg-white dark:bg-slate-900">
            <div className="w-full h-full overflow-hidden flex flex-col bg-white dark:bg-slate-900">
              <DrawerHeader className="border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <DrawerTitle>Edit Kind</DrawerTitle>
                    <DrawerDescription>
                      {editingKind?.medicineName ? `${editingKind.medicineName} · ${editingKind.kindName}` : "Update kind settings and review transactions."}
                    </DrawerDescription>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setEditingKind(null)}>
                    <X className="w-5 h-5" />
                  </Button>
                </div>
              </DrawerHeader>
              <form id="edit-kind-form" onSubmit={handleSaveKindEdit} className="p-4 md:p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="mb-2 block">Kind Name</Label>
                    <Input
                      value={kindEditForm.kindName}
                      onChange={(e) => setKindEditForm((s) => ({ ...s, kindName: e.target.value }))}
                      required
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Checkbox
                        id="edit-kind-threshold-active"
                        checked={kindThresholdActive}
                        onCheckedChange={(checked) => {
                          setKindThresholdActive(Boolean(checked));
                          if (!checked) {
                            setKindEditForm((s) => ({ ...s, warningThreshold: "" }));
                          }
                        }}
                      />
                      <Label htmlFor="edit-kind-threshold-active">Threshold active</Label>
                    </div>
                    <Label className="mb-2 block">Warning Threshold</Label>
                    <Input
                      type="number"
                      value={kindEditForm.warningThreshold}
                      onChange={(e) => setKindEditForm((s) => ({ ...s, warningThreshold: e.target.value }))}
                      disabled={!kindThresholdActive}
                      placeholder={kindThresholdActive ? "Enter threshold" : "Disabled"}
                    />
                  </div>
                  <div>
                    <Label className="mb-2 block">Expiration date</Label>
                    <DatePickerInput
                      value={kindEditForm.expirationDate}
                      onChange={(value) => setKindEditForm((s) => ({ ...s, expirationDate: value }))}
                    />
                  </div>
                  {editingKind?.medicineType === "Pills" && (
                    <>
                      <div>
                        <Label className="mb-2 block">Pills per Strip</Label>
                        <Input
                          type="number"
                          value={kindEditForm.pillsPerStrip}
                          onChange={(e) => setKindEditForm((s) => ({ ...s, pillsPerStrip: e.target.value }))}
                        />
                      </div>
                      <div>
                        <Label className="mb-2 block">Strips per Box</Label>
                        <Input
                          type="number"
                          value={kindEditForm.stripsPerBox}
                          onChange={(e) => setKindEditForm((s) => ({ ...s, stripsPerBox: e.target.value }))}
                        />
                      </div>
                    </>
                  )}
                  {editingKind?.medicineType === "Effervescent" && (
                    <div>
                      <Label className="mb-2 block">Sachets per Box</Label>
                      <Input
                        type="number"
                        value={kindEditForm.sachetsPerBox}
                        onChange={(e) => setKindEditForm((s) => ({ ...s, sachetsPerBox: e.target.value }))}
                      />
                    </div>
                  )}
                  <div className="flex items-center gap-2 mt-8">
                    <Checkbox
                      id="edit-kind-free-sample"
                      checked={kindEditForm.freeSample}
                      onCheckedChange={(checked) => setKindEditForm((s) => ({ ...s, freeSample: Boolean(checked) }))}
                    />
                    <Label htmlFor="edit-kind-free-sample" className="dark:text-slate-100">
                      Free sample
                    </Label>
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold mb-2">Transactions (Added / Dispensed)</h4>
                  <div className="border rounded-md overflow-auto max-h-[45vh]">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-left">Created At</th>
                          <th className="px-3 py-2 text-left">Patient</th>
                          <th className="px-3 py-2 text-left">Direction</th>
                          <th className="px-3 py-2 text-left">Quantity</th>
                          <th className="px-3 py-2 text-left">Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {kindMovementsLoading ? (
                          <tr>
                            <td colSpan={5} className="px-3 py-3 text-slate-500">Loading transactions...</td>
                          </tr>
                        ) : kindMovements.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-3 py-3 text-slate-500">No transactions found</td>
                          </tr>
                        ) : (
                          kindMovements.map((m) => (
                            <tr key={m._id} className="border-t">
                              <td className="px-3 py-2">{new Date(m.createdAt).toLocaleString()}</td>
                              <td className="px-3 py-2">{m.patientCode || m.patientName ? `${m.patientCode ?? "—"} ${m.patientName ? `· ${m.patientName}` : ""}` : "—"}</td>
                              <td className="px-3 py-2">{m.direction}</td>
                              <td className="px-3 py-2">{m.direction === "OUT" ? `-${m.quantity}` : `+${m.quantity}`}</td>
                              <td className="px-3 py-2">{m.reason || m.referenceType || "—"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </form>
              <DrawerFooter className="border-t border-slate-100">
                <Button variant="outline" onClick={() => setEditingKind(null)} disabled={isMutating}>
                  Cancel
                </Button>
                <Button type="submit" form="edit-kind-form" disabled={isMutating}>
                  Save
                </Button>
              </DrawerFooter>
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </div>
  );
}
