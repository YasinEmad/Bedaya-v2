import React, { useEffect, useState } from "react";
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
import { Label } from "@ui/label";
import { Checkbox } from "@ui/checkbox";
import { DataTable } from "@ui/data-table";
import { Loader2, Trash2, Plus, X, ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import {
  fetchMedicines,
  addMedicine,
  addKind,
  updateKindStock,
  deleteKind,
  deleteMedicine,
  type CreateMedicineData,
  type CreateKindData,
  type Medicine,
  type Kind,
  type MedicineType,
} from "../store/slices/pharmacySlice";

export function InventoryControl() {
  const dispatch = useAppDispatch();
  const canEdit = useCanEdit();
  const { medicines, loading } = useAppSelector((s) => s.pharmacy);

  const [isAddMedicineOpen, setIsAddMedicineOpen] = useState(false);
  const [isAddKindOpen, setIsAddKindOpen] = useState(false);
  const [selectedMedicineForKind, setSelectedMedicineForKind] = useState<string | null>(null);
  const [stockDialog, setStockDialog] = useState<{ kindId: string; kindName: string; current: number } | null>(null);
  const [newStock, setNewStock] = useState("");
  const [isMutating, setIsMutating] = useState(false);
  const [expandedMedicineIds, setExpandedMedicineIds] = useState<Set<string>>(new Set());
  const [searchTerm, setSearchTerm] = useState("");

  const [medicineForm, setMedicineForm] = useState<CreateMedicineData>({
    barcode: "",
    name: "",
    kinds: [],
  });

  const [kindForm, setKindForm] = useState<CreateKindData>({
    kindName: "",
    medicineType: "Pills",
    quantity: 0,
    freeSample: false,
  });

  useEffect(() => {
    dispatch(fetchMedicines({ search: searchTerm }));
  }, [dispatch, searchTerm]);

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
      await runWithToast(() => dispatch(addMedicine(medicineForm)).unwrap(), {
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
      dispatch(fetchMedicines({ search: searchTerm }));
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
      quantity: 0,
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
        () => dispatch(addKind({ medicineId: selectedMedicineForKind, kindData: kindForm })).unwrap(),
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
        quantity: 0,
        freeSample: false,
      });
      dispatch(fetchMedicines({ search: searchTerm }));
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
        () => dispatch(updateKindStock({ kindId: stockDialog.kindId, quantity: n })).unwrap(),
        {
          loading: "Updating stock...",
          success: "Stock updated",
          error: "Failed to update stock",
        }
      );
      setStockDialog(null);
      setNewStock("");
      dispatch(fetchMedicines({ search: searchTerm }));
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
      await runWithToast(() => dispatch(deleteKind(kind._id)).unwrap(), {
        loading: "Deleting kind...",
        success: "Kind removed",
        error: "Failed to delete kind",
      });
      dispatch(fetchMedicines({ search: searchTerm }));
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
      await runWithToast(() => dispatch(deleteMedicine(m._id)).unwrap(), {
        loading: "Deleting medicine...",
        success: "Medicine removed",
        error: "Failed to delete medicine",
      });
      dispatch(fetchMedicines({ search: searchTerm }));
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
      { key: "name", header: "Medicine Name" },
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
              width: "w-24",
              render: (_v: unknown, row: Medicine) => (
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
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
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
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id="add-medicine-free-sample"
                            checked={!!kindForm.freeSample}
                            onCheckedChange={(checked) =>
                              setKindForm({ ...kindForm, freeSample: Boolean(checked) })
                            }
                          />
                          <Label htmlFor="add-medicine-free-sample">Free sample</Label>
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

              <Drawer direction="bottom" open={isAddKindOpen} onOpenChange={setIsAddKindOpen}>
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
                    <div>
                      <Label className="mb-2 block">Select Medicine</Label>
                      <Select value={selectedMedicineForKind || ""} onValueChange={setSelectedMedicineForKind}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a medicine" />
                        </SelectTrigger>
                        <SelectContent>
                          {medicines.map((m) => (
                            <SelectItem key={m._id} value={m._id}>
                              {m.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
                      <Label htmlFor="add-existing-free-sample">Free sample</Label>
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
          {loading && medicines.length === 0 ? (
            <div className="flex justify-center py-12 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
          ) : medicines.length === 0 ? (
            <p className="text-center text-slate-400 py-8">No medicines in inventory</p>
          ) : (
            <DataTable
              data={medicines}
              columns={inventoryColumns}
              pageSize={10}
              rowKey="_id"
              searchPlaceholder="Search medicines, barcode, and kinds..."
              searchValue={searchTerm}
              onSearchChange={setSearchTerm}
              onToggleRowExpanded={toggleMedicineExpand}
              isRowExpanded={(row) => expandedMedicineIds.has(row._id)}
              renderSubRow={(medicine: Medicine) =>
                medicine.kinds && medicine.kinds.length > 0 ? (
                  <div className="space-y-2 py-1">
                    {medicine.kinds.map((kind) => (
                      <div
                        key={kind._id}
                        className="bg-white rounded border border-slate-200 p-3 flex items-center justify-between"
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium text-sm">{kind.kindName}</span>
                            <Badge className={getMedicineTypeColor(kind.medicineType)}>
                              {kind.medicineType}
                            </Badge>
                            {kind.freeSample ? (
                              <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200">
                                Free sample
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-slate-500">{getKindTypeSpecificInfo(kind)}</p>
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
          )}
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
    </div>
  );
}
