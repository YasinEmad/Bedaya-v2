import React, { useEffect, useMemo, useState } from "react";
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
import { Plus, Pencil, PackageCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import { apiFetch } from "../lib/api";
import {
  addKind,
  createMedicineByName,
  fetchMedicines,
  type CreateKindData,
  type Medicine,
  type MedicineType,
} from "../store/slices/pharmacySlice";

const REQUEST_BARCODE_PREFIX = "PENDING-";
const REQUESTS_FETCH_LIMIT = 200;

function isPendingMedicine(medicine: Medicine): boolean {
  return String(medicine.barcode || "").startsWith(REQUEST_BARCODE_PREFIX);
}

export function PharmacyRequestsControl() {
  const dispatch = useAppDispatch();
  const canEdit = useCanEdit();
  const { medicines, loading } = useAppSelector((s) => s.pharmacy);

  const [searchTerm, setSearchTerm] = useState("");
  const [isMutating, setIsMutating] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [requestName, setRequestName] = useState("");

  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [editName, setEditName] = useState("");

  const [movingMedicine, setMovingMedicine] = useState<Medicine | null>(null);
  const [moveName, setMoveName] = useState("");
  const [moveBarcode, setMoveBarcode] = useState("");

  const [kindTarget, setKindTarget] = useState<Medicine | null>(null);
  const [kindForm, setKindForm] = useState<CreateKindData>({
    kindName: "",
    medicineType: "Pills",
    expirationDate: "",
    quantity: 0,
    warningThreshold: undefined,
    freeSample: false,
  });

  useEffect(() => {
    dispatch(fetchMedicines({ search: "", page: 1, limit: REQUESTS_FETCH_LIMIT }));
  }, [dispatch]);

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

  const refreshMedicines = () => {
    dispatch(fetchMedicines({ search: "", page: 1, limit: REQUESTS_FETCH_LIMIT }));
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
      await runWithToast(() => dispatch(createMedicineByName({ name: normalized })).unwrap(), {
        loading: "Creating unlisted medicine...",
        success: "Unlisted medicine saved",
        error: "Failed to create unlisted medicine",
      });
      setRequestName("");
      setIsCreateOpen(false);
      refreshMedicines();
    } catch {
      // toast handled in helper
    } finally {
      setIsMutating(false);
    }
  };

  const openEditDrawer = (medicine: Medicine) => {
    setEditingMedicine(medicine);
    setEditName(medicine.name || "");
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMedicine) return;
    const normalized = editName.trim();
    if (!normalized) {
      toast.error("Medicine name is required");
      return;
    }
    setIsMutating(true);
    try {
      await runWithToast(
        async () => {
          const response = await apiFetch(`/api/v1/pharmacy/medicines/${editingMedicine._id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: normalized,
              barcode: editingMedicine.barcode,
            }),
          });
          if (!response.ok) {
            const payload = await response.json().catch(() => ({}));
            throw new Error(payload?.message || "Failed to update medicine");
          }
        },
        {
          loading: "Saving medicine name...",
          success: "Medicine name updated",
          error: (err) => (err instanceof Error ? err.message : "Failed to update medicine"),
        },
      );
      setEditingMedicine(null);
      refreshMedicines();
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
      setMovingMedicine(null);
      refreshMedicines();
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

  const handleAddKind = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kindTarget) return;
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
        () => dispatch(addKind({ medicineId: kindTarget._id, kindData: kindForm })).unwrap(),
        {
          loading: "Adding kind...",
          success: "Kind added successfully",
          error: "Failed to add kind",
        },
      );
      setKindTarget(null);
      resetKindForm();
      refreshMedicines();
    } catch {
      // toast handled in helper
    } finally {
      setIsMutating(false);
    }
  };

  const requestColumns = [
    { key: "name", header: "Medicine Name", width: "w-80" },
    {
      key: "barcode",
      header: "Request Token",
      width: "w-64",
      render: (value: string) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-300">{value}</span>
      ),
    },
    {
      key: "kindsCount",
      header: "Kinds",
      width: "w-28",
      render: (_value: unknown, row: Medicine) => row.kinds?.length ?? 0,
    },
    {
      key: "status",
      header: "Status",
      width: "w-36",
      render: () => (
        <Badge className="bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
          Unlisted
        </Badge>
      ),
    },
    ...(canEdit
      ? [
          {
            key: "actions",
            header: "Actions",
            sortable: false,
            filterable: false,
            width: "w-[320px]",
            render: (_value: unknown, row: Medicine) => (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openEditDrawer(row)}
                  disabled={isMutating}
                >
                  <Pencil className="mr-1 h-3.5 w-3.5" />
                  Edit Name
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setKindTarget(row)}
                  disabled={isMutating}
                >
                  Add Kind
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openMoveDrawer(row)}
                  disabled={isMutating}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <PackageCheck className="mr-1 h-3.5 w-3.5" />
                  Move To Inventory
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
            isLoading={loading}
          />
        </CardContent>
      </Card>

      {canEdit ? (
        <Drawer direction="bottom" open={!!editingMedicine} onOpenChange={(open) => !open && setEditingMedicine(null)}>
          <DrawerContent fullscreen className="p-0 gap-0 bg-white dark:bg-slate-900">
            <div className="w-full h-full overflow-hidden flex flex-col bg-white dark:bg-slate-900">
              <DrawerHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <DrawerTitle>Edit Medicine Name</DrawerTitle>
                    <DrawerDescription>Fix typo or rename this unlisted medicine.</DrawerDescription>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setEditingMedicine(null)}>
                    <X className="h-5 w-5" />
                  </Button>
                </div>
              </DrawerHeader>
              <form onSubmit={handleSaveName} className="flex flex-1 min-h-0 flex-col">
                <div className="p-4 md:p-6 overflow-y-auto flex-1 space-y-4">
                  <div>
                    <Label className="mb-2 block">Medicine Name</Label>
                    <Input value={editName} onChange={(e) => setEditName(e.target.value)} required />
                  </div>
                  <div>
                    <Label className="mb-2 block">Request Token</Label>
                    <Input value={editingMedicine?.barcode || ""} disabled />
                  </div>
                </div>
                <DrawerFooter className="gap-2 sm:justify-end">
                  <Button type="button" variant="outline" onClick={() => setEditingMedicine(null)} disabled={isMutating}>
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

      {canEdit ? (
        <Drawer direction="bottom" open={!!movingMedicine} onOpenChange={(open) => !open && setMovingMedicine(null)}>
          <DrawerContent fullscreen className="p-0 gap-0 bg-white dark:bg-slate-900">
            <div className="w-full h-full overflow-hidden flex flex-col bg-white dark:bg-slate-900">
              <DrawerHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <DrawerTitle>Move To Inventory</DrawerTitle>
                    <DrawerDescription>
                      Set a real barcode to convert this medicine from unlisted to inventory.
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
                      placeholder="Enter real barcode"
                      required
                    />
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

      {canEdit ? (
        <Drawer direction="bottom" open={!!kindTarget} onOpenChange={(open) => !open && setKindTarget(null)}>
          <DrawerContent fullscreen className="p-0 gap-0 bg-white dark:bg-slate-900">
            <div className="w-full h-full overflow-hidden flex flex-col bg-white dark:bg-slate-900">
              <DrawerHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <DrawerTitle>Add Kind</DrawerTitle>
                    <DrawerDescription>
                      {kindTarget ? `Add kind details for ${kindTarget.name}` : "Add kind details"}
                    </DrawerDescription>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setKindTarget(null)}>
                    <X className="h-5 w-5" />
                  </Button>
                </div>
              </DrawerHeader>
              <form onSubmit={handleAddKind} className="flex flex-1 min-h-0 flex-col">
                <div className="space-y-4 p-4 md:p-6 overflow-y-auto flex-1">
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
                    <Label className="mb-2 block">Initial quantity</Label>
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
                </div>
                <DrawerFooter className="gap-2 sm:justify-end">
                  <Button type="button" variant="outline" onClick={() => setKindTarget(null)} disabled={isMutating}>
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
      ) : null}
    </div>
  );
}
