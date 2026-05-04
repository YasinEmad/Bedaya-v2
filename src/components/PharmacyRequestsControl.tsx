import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { Badge } from "@ui/badge";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@ui/drawer";
import { DataTable } from "@ui/data-table";
import { DatePickerInput } from "@ui/date-picker-input";
import { Checkbox } from "@ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui/select";
import { Plus, PackageCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import { useFormTelemetry } from "../lib/formTelemetry";
import { apiFetch } from "../lib/api";
import { addKindApi, createMedicineByNameApi, fetchMedicinesList } from "../lib/pharmacyApi";
import { queryKeys, usePharmacyMedicinesListQuery } from "../lib/queries";
import { baseUnitLabel, stockQuantityShortLabel } from "../lib/pharmacyUnits";
import type { CreateKindData, Medicine, MedicineType } from "../lib/types/domain";

const REQUEST_BARCODE_PREFIX = "PENDING-";
const REQUESTS_FETCH_LIMIT = 200;

function isPendingMedicine(medicine: Medicine): boolean {
  return String(medicine.barcode || "").startsWith(REQUEST_BARCODE_PREFIX);
}

export function PharmacyRequestsControl() {
  const queryClient = useQueryClient();
  const canEdit = useCanEdit();
  const medicinesQuery = usePharmacyMedicinesListQuery({
    search: "",
    page: 1,
    limit: REQUESTS_FETCH_LIMIT,
  });
  const medicines = medicinesQuery.data?.data ?? [];
  const requestsTableLoading = medicinesQuery.isLoading;
  const requestsTableRefreshing =
    medicinesQuery.isFetching && !medicinesQuery.isLoading && Boolean(medicinesQuery.data);

  const [searchTerm, setSearchTerm] = useState("");
  const [isMutating, setIsMutating] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [requestName, setRequestName] = useState("");

  const [movingMedicine, setMovingMedicine] = useState<Medicine | null>(null);
  const [moveName, setMoveName] = useState("");
  const [moveBarcode, setMoveBarcode] = useState("");

  const { markSubmitted: markCreateRequestSubmitted } = useFormTelemetry(
    "unlisted-medicine-request",
    "Create Unlisted Medicine Request",
    isCreateOpen,
  );
  const { markSubmitted: markMoveMedicineSubmitted } = useFormTelemetry(
    "convert-medicine-request",
    "Convert Unlisted Medicine to Inventory",
    Boolean(movingMedicine),
  );

  const [kindForm, setKindForm] = useState<CreateKindData>({
    kindName: "",
    medicineType: "Pills",
    expirationDate: "",
    quantity: 0,
    warningThreshold: undefined,
    freeSample: false,
  });

  const pendingMedicines = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const pending = medicines.filter(isPendingMedicine);
    if (!query) return pending;
    return pending.filter((medicine) => {
      const haystack = [
        medicine.name,
        medicine.barcode,
        ...(medicine.kinds || []).map((k) => `${k.kindName} ${k.medicineType}`),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [medicines, searchTerm]);

  const refreshMedicines = async (): Promise<Medicine[]> => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.pharmacy.medicinesList({
      search: "",
      page: 1,
      limit: REQUESTS_FETCH_LIMIT,
    }) });
    const r = await fetchMedicinesList({ search: "", page: 1, limit: REQUESTS_FETCH_LIMIT });
    return r.data;
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = requestName.trim();
    if (!normalized) {
      toast.error("Medicine name is required");
      return;
    }
    setIsMutating(true);
    try {
      await runWithToast(() => createMedicineByNameApi({ name: normalized }), {
        loading: "Creating unlisted medicine...",
        success: "Unlisted medicine saved",
        error: "Failed to create unlisted medicine",
      });
      markCreateRequestSubmitted();
      setRequestName("");
      setIsCreateOpen(false);
      void refreshMedicines();
    } catch {
      // toast handled in helper
    } finally {
      setIsMutating(false);
    }
  };

  const openMoveDrawer = (medicine: Medicine) => {
    setMovingMedicine(medicine);
    setMoveName(medicine.name || "");
    setMoveBarcode("");
    resetKindForm();
  };

  const handleMoveToInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movingMedicine) return;
    const normalizedName = moveName.trim();
    const normalizedBarcode = moveBarcode.trim();
    if (!normalizedName || !normalizedBarcode) {
      toast.error("Name and barcode are required");
      return;
    }
    if (normalizedBarcode.startsWith(REQUEST_BARCODE_PREFIX)) {
      toast.error("Use a real barcode to move this medicine to inventory");
      return;
    }
    setIsMutating(true);
    try {
      await runWithToast(
        async () => {
          const response = await apiFetch(`/api/v1/pharmacy/medicines/${movingMedicine._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: normalizedName,
              barcode: normalizedBarcode,
            }),
          });
          if (!response.ok) {
            const payload = await response.json().catch(() => ({}));
            throw new Error(payload?.message || "Failed to move medicine");
          }
        },
        {
          loading: "Moving medicine to inventory...",
          success: "Medicine moved to inventory",
          error: (err) => (err instanceof Error ? err.message : "Failed to move medicine"),
        },
      );
      markMoveMedicineSubmitted();
      setMovingMedicine(null);
      void refreshMedicines();
    } catch {
      // toast handled in helper
    } finally {
      setIsMutating(false);
    }
  };

  const resetKindForm = () => {
    setKindForm({
      kindName: "",
      medicineType: "Pills",
      expirationDate: "",
      quantity: 0,
      warningThreshold: undefined,
      freeSample: false,
    });
  };

  const handleAddKind = async () => {
    if (!movingMedicine) return;
    if (!kindForm.kindName.trim()) {
      toast.error("Kind name is required");
      return;
    }
    if (!kindForm.expirationDate) {
      toast.error("Expiration date is required");
      return;
    }
    if ((kindForm.quantity ?? 0) <= 0) {
      toast.error("Quantity must be greater than 0");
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
        () => addKindApi(movingMedicine._id, kindForm),
        {
          loading: "Adding kind...",
          success: "Kind added successfully",
          error: "Failed to add kind",
        },
      );
      markMoveMedicineSubmitted();
      resetKindForm();
      const latest = await refreshMedicines();
      const updated = latest.find((medicine) => medicine._id === movingMedicine._id);
      if (updated) setMovingMedicine(updated);
    } catch {
      // toast handled in helper
    } finally {
      setIsMutating(false);
    }
  };

  const requestColumns = [
    { key: "name", header: "Medicine Name", width: "w-80" },
    {
      key: "createdAt",
      header: "Created At",
      width: "w-52",
      render: (value: string) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {value ? new Date(value).toLocaleString() : "—"}
        </span>
      ),
    },
    ...(canEdit
      ? [
          {
            key: "actions",
            header: "Actions",
            sortable: false,
            filterable: false,
            width: "w-[220px]",
            render: (_value: unknown, row: Medicine) => (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openMoveDrawer(row)}
                  disabled={isMutating}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <PackageCheck className="mr-1 h-3.5 w-3.5" />
                  Manage + Move
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Card className="border-slate-100 shadow-sm overflow-hidden">
        <CardHeader className="bg-white border-b border-slate-100 px-6 py-5 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-xl font-bold text-slate-900">Unlisted Medicines</CardTitle>
            <p className="text-sm text-slate-500 mt-1">
              Medicines added from clinic treatments that still need inventory details.
            </p>
          </div>
          {canEdit ? (
            <Drawer direction="bottom" open={isCreateOpen} onOpenChange={setIsCreateOpen}>
              <DrawerTrigger asChild>
                <Button className="bg-primary hover:bg-primary/90 text-white">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Unlisted Medicine
                </Button>
              </DrawerTrigger>
              <DrawerContent fullscreen className="p-0 gap-0 bg-white dark:bg-slate-900">
                <div className="w-full h-full overflow-hidden flex flex-col bg-white dark:bg-slate-900">
                  <DrawerHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <DrawerTitle>Create Unlisted Medicine</DrawerTitle>
                        <DrawerDescription>
                          Add a medicine request by name. It stays in this tab until moved to inventory.
                        </DrawerDescription>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => setIsCreateOpen(false)}>
                        <X className="h-5 w-5" />
                      </Button>
                    </div>
                  </DrawerHeader>
                  <form onSubmit={handleCreateRequest} className="flex flex-1 min-h-0 flex-col">
                    <div className="p-4 md:p-6 overflow-y-auto flex-1">
                      <Label className="mb-2 block">Medicine Name</Label>
                      <Input
                        value={requestName}
                        onChange={(e) => setRequestName(e.target.value)}
                        placeholder="e.g., New treatment medicine"
                        required
                      />
                    </div>
                    <DrawerFooter className="gap-2 sm:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsCreateOpen(false)}
                        disabled={isMutating}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={isMutating}>
                        Save
                      </Button>
                    </DrawerFooter>
                  </form>
                </div>
              </DrawerContent>
            </Drawer>
          ) : null}
        </CardHeader>
        <CardContent className="p-6">
          <DataTable
            data={pendingMedicines}
            columns={requestColumns}
            pageSize={10}
            rowKey="_id"
            searchPlaceholder="Search unlisted medicines..."
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            isLoading={requestsTableLoading}
            isRefreshing={requestsTableRefreshing}
          />
        </CardContent>
      </Card>

      {canEdit ? (
        <Drawer direction="bottom" open={!!movingMedicine} onOpenChange={(open) => !open && setMovingMedicine(null)}>
          <DrawerContent fullscreen className="p-0 gap-0 bg-white dark:bg-slate-900">
            <div className="w-full h-full overflow-hidden flex flex-col bg-white dark:bg-slate-900">
              <DrawerHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <DrawerTitle>Manage + Move To Inventory</DrawerTitle>
                    <DrawerDescription>
                      Edit medicine details, manage kinds, then set a real barcode to move into inventory.
                    </DrawerDescription>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setMovingMedicine(null)}>
                    <X className="h-5 w-5" />
                  </Button>
                </div>
              </DrawerHeader>
              <form onSubmit={handleMoveToInventory} className="flex flex-1 min-h-0 flex-col">
                <div className="p-4 md:p-6 overflow-y-auto flex-1 space-y-4">
                  <div>
                    <Label className="mb-2 block">Medicine Name</Label>
                    <Input value={moveName} onChange={(e) => setMoveName(e.target.value)} required />
                  </div>
                  <div>
                    <Label className="mb-2 block">Barcode</Label>
                    <Input
                      value={moveBarcode}
                      onChange={(e) => setMoveBarcode(e.target.value)}
                      placeholder="Enter barcode"
                      required
                    />
                  </div>

                  <div className="border-t pt-4">
                    <div className="mb-3">
                      <Label className="block">Existing Kinds</Label>
                    </div>
                    {movingMedicine?.kinds && movingMedicine.kinds.length > 0 ? (
                      <div className="space-y-2">
                        {movingMedicine.kinds.map((kind) => (
                          <div
                            key={kind._id}
                            className="rounded-md border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="font-medium text-slate-900 dark:text-slate-100">
                                  {kind.kindName}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {kind.medicineType} · Exp: {kind.expirationDate || "—"}
                                </p>
                              </div>
                              <Badge variant="secondary">
                                Stock: {kind.quantity} {baseUnitLabel(kind.medicineType)}
                              </Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">No kinds added yet</p>
                    )}
                  </div>

                  <div className="border-t pt-4 space-y-4">
                    <h4 className="font-semibold text-sm">Add Kind</h4>
                    <div>
                      <Label className="mb-2 block">Kind Name</Label>
                      <Input
                        value={kindForm.kindName}
                        onChange={(e) => setKindForm({ ...kindForm, kindName: e.target.value })}
                        placeholder="e.g., 500mg"
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block">Type</Label>
                      <Select
                        value={kindForm.medicineType}
                        onValueChange={(value) =>
                          setKindForm({ ...kindForm, medicineType: value as MedicineType })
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
                    <div>
                      <Label className="mb-2 block">
                        {stockQuantityShortLabel(kindForm.medicineType)}
                      </Label>
                      <Input
                        type="number"
                        value={kindForm.quantity}
                        onChange={(e) => setKindForm({ ...kindForm, quantity: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <Label className="mb-2 block">Expiration date</Label>
                      <DatePickerInput
                        value={kindForm.expirationDate}
                        onChange={(value) => setKindForm({ ...kindForm, expirationDate: value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="request-threshold-active"
                          checked={kindForm.warningThreshold !== -1}
                          onCheckedChange={(checked) =>
                            setKindForm({
                              ...kindForm,
                              warningThreshold: checked ? undefined : -1,
                            })
                          }
                        />
                        <Label htmlFor="request-threshold-active">Threshold active</Label>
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
                                e.target.value.trim() === "" ? undefined : Number(e.target.value),
                            })
                          }
                          disabled={kindForm.warningThreshold === -1}
                          placeholder={kindForm.warningThreshold === -1 ? "Disabled" : "Enter threshold"}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="request-free-sample"
                        checked={!!kindForm.freeSample}
                        onCheckedChange={(checked) =>
                          setKindForm({ ...kindForm, freeSample: Boolean(checked) })
                        }
                      />
                      <Label htmlFor="request-free-sample">Free sample</Label>
                    </div>
                    {kindForm.medicineType === "Pills" ? (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Label className="mb-2 block">Pills per Strip</Label>
                          <Input
                            type="number"
                            value={kindForm.pillsPerStrip || ""}
                            onChange={(e) =>
                              setKindForm({
                                ...kindForm,
                                pillsPerStrip: Number(e.target.value) || undefined,
                              })
                            }
                          />
                        </div>
                        <div>
                          <Label className="mb-2 block">Strips per Box</Label>
                          <Input
                            type="number"
                            value={kindForm.stripsPerBox || ""}
                            onChange={(e) =>
                              setKindForm({
                                ...kindForm,
                                stripsPerBox: Number(e.target.value) || undefined,
                              })
                            }
                          />
                        </div>
                      </div>
                    ) : null}
                    {kindForm.medicineType === "Effervescent" ? (
                      <div>
                        <Label className="mb-2 block">Sachets per Box</Label>
                        <Input
                          type="number"
                          value={kindForm.sachetsPerBox || ""}
                          onChange={(e) =>
                            setKindForm({
                              ...kindForm,
                              sachetsPerBox: Number(e.target.value) || undefined,
                            })
                          }
                        />
                      </div>
                    ) : null}
                    <Button type="button" variant="outline" onClick={() => void handleAddKind()} disabled={isMutating}>
                      Add Kind
                    </Button>
                  </div>
                </div>
                <DrawerFooter className="gap-2 sm:justify-end">
                  <Button type="button" variant="outline" onClick={() => setMovingMedicine(null)} disabled={isMutating}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isMutating}>
                    Move
                  </Button>
                </DrawerFooter>
              </form>
            </div>
          </DrawerContent>
        </Drawer>
      ) : null}
    </div>
  );
}
