import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Button } from "@ui/button";
import { DataTable } from "@ui/data-table";
import { Badge } from "@ui/badge";
import {
  Dialog,
  DialogTrigger,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogContent,
} from "@ui/dialog";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { Checkbox } from "@ui/checkbox";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import {
  fetchMedicines,
  addMedicine,
  updateMedicineStock,
  deleteMedicine,
  type CreateMedicineData,
} from "../store/slices/pharmacySlice";
import type { Medicine } from "../store/slices/pharmacySlice";

export function InventoryControl() {
  const dispatch = useAppDispatch();
  const canEdit = useCanEdit();
  const { medicines, loading } = useAppSelector((s) => s.pharmacy);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [stockDialog, setStockDialog] = useState<{ id: string; name: string; current: number } | null>(null);
  const [newStock, setNewStock] = useState("");
  const [isMutating, setIsMutating] = useState(false);
  const [form, setForm] = useState<CreateMedicineData>({
    name: "",
    genericName: "",
    category: "General",
    dosage: "",
    unit: "tablet",
    stock: 0,
    minStock: 5,
    maxStock: 1000,
    expiryDate: new Date().toISOString().slice(0, 10),
    batchNumber: "",
    manufacturer: "",
    price: 0,
    requiresPrescription: false,
    description: "",
  });

  useEffect(() => {
    dispatch(fetchMedicines());
  }, [dispatch]);

  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.batchNumber.trim()) {
      toast.error("Name and batch number are required");
      return;
    }
    setIsMutating(true);
    try {
      await runWithToast(() => dispatch(addMedicine(form)).unwrap(), {
        loading: "Adding medicine...",
        success: "Medicine added",
        error: "Failed to add medicine",
      });
      setIsAddOpen(false);
      setForm({
        name: "",
        genericName: "",
        category: "General",
        dosage: "",
        unit: "tablet",
        stock: 0,
        minStock: 5,
        maxStock: 1000,
        expiryDate: new Date().toISOString().slice(0, 10),
        batchNumber: "",
        manufacturer: "",
        price: 0,
        requiresPrescription: false,
        description: "",
      });
      dispatch(fetchMedicines());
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
        () => dispatch(updateMedicineStock({ id: stockDialog.id, stock: n })).unwrap(),
        {
          loading: "Updating stock...",
          success: "Stock updated",
          error: "Failed to update stock",
        },
      );
      setStockDialog(null);
      setNewStock("");
      dispatch(fetchMedicines());
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleDelete = async (m: Medicine) => {
    if (!confirm(`Delete ${m.name} from inventory?`)) return;
    setIsMutating(true);
    try {
      await runWithToast(() => dispatch(deleteMedicine(m._id)).unwrap(), {
        loading: "Deleting medicine...",
        success: "Removed",
        error: "Failed to delete",
      });
      dispatch(fetchMedicines());
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const rows = medicines.map((m) => ({
    _id: m._id,
    name: m.name,
    batchNumber: m.batchNumber,
    category: m.category,
    dosage: m.dosage,
    unit: m.unit,
    stock: m.stock,
    minStock: m.minStock,
    expiryDate: m.expiryDate,
    low: m.stock <= m.minStock,
    actions: "",
  }));

  const columns = [
    {
      key: "batchNumber",
      header: "Batch",
      render: (v: string) => <span className="font-mono text-xs">{v}</span>,
    },
    { key: "name", header: "Medicine" },
    { key: "category", header: "Category", render: (v: string) => <Badge variant="outline">{v}</Badge> },
    { key: "dosage", header: "Dosage" },
    {
      key: "stock",
      header: "Stock",
      render: (v: number, row: { low: boolean }) => (
        <span className={row.low ? "text-amber-700 font-semibold" : ""}>{v}</span>
      ),
    },
    { key: "minStock", header: "Min" },
    { key: "expiryDate", header: "Expiry" },
    {
      key: "actions",
      header: "Actions",
      render: (_: string, row: (typeof rows)[0]) =>
        canEdit ? (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setStockDialog({
                  id: row._id,
                  name: row.name,
                  current: row.stock,
                });
                setNewStock(String(row.stock));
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
              onClick={() => handleDelete(medicines.find((x) => x._id === row._id)!)}
              disabled={isMutating}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Card className="border-slate-100 shadow-sm overflow-hidden">
        <CardHeader className="bg-white border-b border-slate-100 px-6 py-5 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-xl font-bold text-slate-900">
              Inventory Control
            </CardTitle>
            <p className="text-sm text-slate-500 mt-1">
              Stock levels from the pharmacy API
            </p>
          </div>
          {canEdit && (
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200">
                Add medicine
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Add medicine</DialogTitle>
                <DialogDescription>
                  Required fields are saved to the server.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddMedicine} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Name</Label>
                    <Input
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <Label>Batch #</Label>
                    <Input
                      value={form.batchNumber}
                      onChange={(e) =>
                        setForm({ ...form, batchNumber: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Category</Label>
                    <Input
                      value={form.category}
                      onChange={(e) =>
                        setForm({ ...form, category: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <Label>Dosage</Label>
                    <Input
                      value={form.dosage}
                      onChange={(e) =>
                        setForm({ ...form, dosage: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Unit</Label>
                    <Input
                      value={form.unit}
                      onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Expiry</Label>
                    <Input
                      type="date"
                      value={form.expiryDate}
                      onChange={(e) =>
                        setForm({ ...form, expiryDate: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Stock</Label>
                    <Input
                      type="number"
                      value={form.stock}
                      onChange={(e) =>
                        setForm({ ...form, stock: Number(e.target.value) })
                      }
                    />
                  </div>
                  <div>
                    <Label>Min</Label>
                    <Input
                      type="number"
                      value={form.minStock}
                      onChange={(e) =>
                        setForm({ ...form, minStock: Number(e.target.value) })
                      }
                    />
                  </div>
                  <div>
                    <Label>Max</Label>
                    <Input
                      type="number"
                      value={form.maxStock}
                      onChange={(e) =>
                        setForm({ ...form, maxStock: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
                <div>
                  <Label>Price</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.price}
                    onChange={(e) =>
                      setForm({ ...form, price: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="rx"
                    checked={form.requiresPrescription}
                    onCheckedChange={(c) =>
                      setForm({ ...form, requiresPrescription: Boolean(c) })
                    }
                  />
                  <Label htmlFor="rx">Prescription required</Label>
                </div>
                <DialogFooter className="gap-2 sm:justify-end">
                  <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)} disabled={isMutating}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isMutating}>Save</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {loading && medicines.length === 0 ? (
            <div className="flex justify-center py-12 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
          ) : (
            <DataTable columns={columns} data={rows} pageSize={15} />
          )}
        </CardContent>
      </Card>

      {canEdit && (
      <Dialog open={!!stockDialog} onOpenChange={() => setStockDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust stock — {stockDialog?.name}</DialogTitle>
            <DialogDescription>
              Current: {stockDialog?.current}
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label>New stock quantity</Label>
            <Input
              type="number"
              value={newStock}
              onChange={(e) => setNewStock(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStockDialog(null)} disabled={isMutating}>
              Cancel
            </Button>
            <Button onClick={applyStockUpdate} disabled={isMutating}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      )}
    </div>
  );
}
