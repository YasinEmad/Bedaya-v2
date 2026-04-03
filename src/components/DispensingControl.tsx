import React, { useEffect, useMemo, useRef, useState } from "react";
import { useDismissOnPointerOutside } from "../hooks/useDismissOnPointerOutside";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { Badge } from "@ui/badge";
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
import { Pill, Search, Plus, Loader2, X } from "lucide-react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@ui/select";
import { toast } from "sonner";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import {
  fetchDispensingHistory,
  fetchMedicines,
  dispenseMedicine,
  type Medicine,
  type Kind,
} from "../store/slices/pharmacySlice";
import {
  fetchAdultPatients,
  fetchPediatricPatients,
} from "../store/slices/patientsSlice";
import { resolvePatientCode } from "../utils/patientDisplay";

type MedLine = {
  medicineId: string;
  kindId: string;
  quantity: string;
  medicineNameInput: string;
  kindNameInput: string;
  showMedicineSuggestions: boolean;
  showKindSuggestions: boolean;
};

function DispensingMedicineField({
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
  const listOpen = medItem.showMedicineSuggestions;
  useDismissOnPointerOutside(listOpen, rootRef, () =>
    onMedicineChange(index, { showMedicineSuggestions: false })
  );

  const filteredMedicines = useMemo(() => {
    const query = medItem.medicineNameInput.trim().toLowerCase();
    return medicines.filter((med) => {
      if (!query) return true;
      return (
        (med.name?.toLowerCase() || "").includes(query) ||
        (med.barcode?.toLowerCase() || "").includes(query)
      );
    });
  }, [medicines, medItem.medicineNameInput]);

  return (
    <div className="col-span-1 md:col-span-2 relative" ref={rootRef}>
      <Label className="text-xs font-semibold text-slate-500 mb-1.5 block">
        Medicine
      </Label>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
        <Input
          type="text"
          placeholder="Search name…"
          value={medItem.medicineNameInput}
          onChange={(e) => {
            const nextValue = e.target.value;
            onMedicineChange(index, { medicineNameInput: nextValue, showMedicineSuggestions: true });

            const exactMatch = medicines.find(
              (m) => (m.name?.toLowerCase() || "") === nextValue.trim().toLowerCase()
            );

            if (exactMatch) {
              onMedicineChange(index, {
                medicineId: exactMatch._id,
                kindId: "",
                kindNameInput: "",
              });
            } else {
              onMedicineChange(index, {
                medicineId: "",
                kindId: "",
                kindNameInput: "",
              });
            }
          }}
<<<<<<< HEAD
          onFocus={() => onMedicineChange(index, "showMedicineSuggestions", true)}
          className="pl-9 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg"
=======
          onFocus={() => onMedicineChange(index, { showMedicineSuggestions: true })}
          className="pl-9 bg-white border-slate-200 rounded-lg"
>>>>>>> 56cba23 (Improve dispensing dropdown reliability and update related modules)
          autoComplete="off"
        />
      </div>
      {listOpen && (
<<<<<<< HEAD
        <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {medicines
            .filter(
              (med) =>
                med.name
                  .toLowerCase()
                  .includes(medItem.medicineNameInput.toLowerCase()) ||
                med.barcode
                  .toLowerCase()
                  .includes(medItem.medicineNameInput.toLowerCase())
            )
            .map((med) => (
              <div
                key={med._id}
                className="p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-50 dark:border-slate-800 last:border-0"
                onMouseDown={() => {
                  onMedicineChange(index, "medicineId", med._id);
                  onMedicineChange(index, "medicineNameInput", med.name);
                  onMedicineChange(index, "showMedicineSuggestions", false);
                  onMedicineChange(index, "kindId", "");
                  onMedicineChange(index, "kindNameInput", "");
=======
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {filteredMedicines.length === 0 ? (
            <div className="p-3 text-sm text-slate-500">No matching medicine found.</div>
          ) : (
            filteredMedicines.map((med) => (
              <div
                key={med._id}
                className="p-3 cursor-pointer hover:bg-slate-50 border-b border-slate-50 last:border-0"
                onMouseDown={(e) => {
                  console.log('Selecting medicine:', med._id, med.name);
                  e.preventDefault();
                  e.stopPropagation();
                  onMedicineChange(index, {
                    medicineId: med._id,
                    medicineNameInput: med.name,
                    showMedicineSuggestions: false,
                    kindId: "",
                    kindNameInput: "",
                  });
>>>>>>> 56cba23 (Improve dispensing dropdown reliability and update related modules)
                }}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <span className="font-medium text-slate-900 dark:text-slate-100">{med.name}</span>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{med.barcode}</p>
                  </div>
                  <Badge variant="secondary">{med.kinds?.length || 0} kinds</Badge>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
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
    return kinds.filter((kind) =>
      (kind.kindName?.toLowerCase() || "").includes(query)
    );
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

            const exactKind = kinds.find(
              (k) => (k.kindName?.toLowerCase() || "") === nextValue.trim().toLowerCase()
            );

            if (exactKind) {
              onMedicineChange(index, { kindId: exactKind._id });
            } else {
              onMedicineChange(index, { kindId: "" });
            }
          }}
<<<<<<< HEAD
          onFocus={() => onMedicineChange(index, "showKindSuggestions", true)}
          className="pl-9 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg"
=======
          onFocus={() => onMedicineChange(index, { showKindSuggestions: true })}
          className="pl-9 bg-white border-slate-200 rounded-lg"
>>>>>>> 56cba23 (Improve dispensing dropdown reliability and update related modules)
          autoComplete="off"
          disabled={!medItem.medicineId}
        />
      </div>
<<<<<<< HEAD
      {listOpen && kinds.length > 0 && (
        <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {kinds
            .filter((kind) =>
              kind.kindName
                .toLowerCase()
                .includes(medItem.kindNameInput.toLowerCase())
            )
            .map((kind) => (
              <div
                key={kind._id}
                className="p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-50 dark:border-slate-800 last:border-0"
                onMouseDown={() => {
                  onMedicineChange(index, "kindId", kind._id);
                  onMedicineChange(index, "kindNameInput", kind.kindName);
                  onMedicineChange(index, "showKindSuggestions", false);
=======
      {listOpen && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {filteredKinds.length === 0 ? (
            <div className="p-3 text-sm text-slate-500">No matching kind found.</div>
          ) : (
            filteredKinds.map((kind) => (
              <div
                key={kind._id}
                className="p-3 cursor-pointer hover:bg-slate-50 border-b border-slate-50 last:border-0"
                onMouseDown={(e) => {
                  console.log('Selecting kind:', kind._id, kind.kindName);
                  e.preventDefault();
                  e.stopPropagation();
                  onMedicineChange(index, {
                    kindId: kind._id,
                    kindNameInput: kind.kindName,
                    showKindSuggestions: false,
                  });
>>>>>>> 56cba23 (Improve dispensing dropdown reliability and update related modules)
                }}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <span className="font-medium text-slate-900 dark:text-slate-100">{kind.kindName}</span>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{kind.medicineType}</p>
                  </div>
                  <Badge variant="secondary">Stock: {kind.quantity}</Badge>
                </div>
              </div>
            ))) }
        </div>
      )}
    </div>
  );
}

export function DispensingControl() {
  const dispatch = useAppDispatch();
  const canEdit = useCanEdit();
  const { dispensingHistory, medicines, loading } = useAppSelector(
    (s) => s.pharmacy
  );
  const { adultPatients, pediatricPatients } = useAppSelector(
    (s) => s.patients
  );

  const [isDispenseDialogOpen, setIsDispenseDialogOpen] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [medsToDispense, setMedsToDispense] = useState<MedLine[]>([
    {
      medicineId: "",
      kindId: "",
      quantity: "",
      medicineNameInput: "",
      kindNameInput: "",
      showMedicineSuggestions: false,
      showKindSuggestions: false,
    },
  ]);

  useEffect(() => {
    dispatch(fetchDispensingHistory());
    dispatch(fetchMedicines());
    dispatch(fetchAdultPatients({ page: 1, limit: 500 }));
    dispatch(fetchPediatricPatients({ page: 1, limit: 500 }));
  }, [dispatch]);

  useEffect(() => {
    if (!isDispenseDialogOpen) {
      setMedsToDispense((rows) =>
        rows.map((r) => ({ ...r, showMedicineSuggestions: false, showKindSuggestions: false }))
      );
    }
  }, [isDispenseDialogOpen]);

  const patientOptions = useMemo(() => {
    const a = adultPatients.map((p) => ({
      id: p._id,
      label: `${p.patientName} (${p.patientCode}) · Adult`,
    }));
    const b = pediatricPatients.map((p) => ({
      id: p._id,
      label: `${p.patientName} (${p.patientCode}) · Pediatric`,
    }));
    return [...a, ...b];
  }, [adultPatients, pediatricPatients]);

  const selectedPatient = useMemo(() => {
    const all = [...adultPatients, ...pediatricPatients];
    return all.find((p) => p._id === selectedPatientId);
  }, [adultPatients, pediatricPatients, selectedPatientId]);

  const selectedPatientName = selectedPatient?.patientName ?? "";

  const handleMedicationChange = (
    index: number,
    updates: Partial<MedLine>
  ) => {
    setMedsToDispense((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...updates } : item))
    );
  };

  const handleAddMedicationField = () => {
    setMedsToDispense([
      ...medsToDispense,
      {
        medicineId: "",
        kindId: "",
        quantity: "",
        medicineNameInput: "",
        kindNameInput: "",
        showMedicineSuggestions: false,
        showKindSuggestions: false,
      },
    ]);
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
      const qty = parseInt(line.quantity, 10);
      if (!line.kindId || Number.isNaN(qty) || qty <= 0) {
        toast.error("Each line needs a kind and valid quantity");
        return;
      }
    }

    try {
      setIsMutating(true);
      const lines = medsToDispense.map((line) => {
        const qty = parseInt(line.quantity, 10);
        const medicine = medicines.find((m) => m._id === line.medicineId);
        const kind = medicine?.kinds?.find((k) => k._id === line.kindId);
        return {
          kindId: line.kindId,
          quantity: qty,
          notes: `Dispensed from ${medicine?.name} - ${kind?.kindName}`,
        };
      });
      await runWithToast(async () => {
        await dispatch(
          dispenseMedicine({
            patientId: selectedPatientId,
            patientName,
            patientCode: selectedPatient?.patientCode,
            lines,
          })
        ).unwrap();
      }, {
        loading: "Dispensing medicines...",
        success: "Dispensed",
        error: "Dispense failed — check stock",
      });
      setIsDispenseDialogOpen(false);
      setSelectedPatientId("");
      setMedsToDispense([
        {
          medicineId: "",
          kindId: "",
          quantity: "",
          medicineNameInput: "",
          kindNameInput: "",
          showMedicineSuggestions: false,
          showKindSuggestions: false,
        },
      ]);
      dispatch(fetchDispensingHistory());
      dispatch(fetchMedicines());
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const tableRows = useMemo(
    () =>
      dispensingHistory.map((r) => ({
        patientCode: resolvePatientCode(
          r.patientId,
          adultPatients,
          pediatricPatients,
          r.patientCode
        ),
        patientName: r.patientName,
        kindName: r.kindName || "Unknown",
        quantity: r.quantity,
        dispensedAt: r.dispensedAt,
      })),
    [dispensingHistory, adultPatients, pediatricPatients]
  );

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
      key: "kindName",
      header: "Medication Kind",
      render: (v: string, row: { quantity: number }) => (
        <Badge variant="secondary" className="text-xs">
          {v} × {row.quantity}
        </Badge>
      ),
    },
    {
      key: "dispensedAt",
      header: "When",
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
<<<<<<< HEAD
              </DrawerTrigger>
              <DrawerContent fullscreen className="p-0 gap-0">
                <div className="bg-white dark:bg-slate-900 w-full h-full overflow-hidden flex flex-col">
                  <DrawerHeader className="px-8 py-6 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                    <div className="w-full flex justify-end">
                      <Button variant="ghost" size="icon" onClick={() => setIsDispenseDialogOpen(false)}>
                        <X className="w-5 h-5" />
                      </Button>
                    </div>
                    <div className="p-3 bg-green-50 dark:bg-emerald-500/15 rounded-full mb-2">
=======
              </DialogTrigger>
              <DialogContent className="fixed inset-0 w-screen h-screen max-w-none rounded-none bg-slate-950/95 backdrop-blur-sm p-0 flex items-center justify-center z-50">
                <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
                  <DialogHeader className="px-8 py-6 border-b border-slate-100 bg-white items-center">
                    <div className="p-3 bg-green-50 rounded-full mb-2">
>>>>>>> 56cba23 (Improve dispensing dropdown reliability and update related modules)
                      <Pill className="w-6 h-6 text-primary" />
                    </div>
                    <DrawerTitle className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                      Dispense medicine
                    </DrawerTitle>
                    <DrawerDescription className="text-center text-slate-500 dark:text-slate-400">
                      Select patient, medicine, and kind from inventory.
                    </DrawerDescription>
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
                      <Select
                        value={selectedPatientId}
                        onValueChange={setSelectedPatientId}
                        disabled={isMutating}
                      >
                        <SelectTrigger
                          id="patient-select"
                          className="h-12 bg-slate-50 border-slate-200 rounded-xl"
                        >
                          <SelectValue placeholder="Select patient…" />
                        </SelectTrigger>
                        <SelectContent>
                          {patientOptions.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          Lines
                        </h3>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAddMedicationField}
                          disabled={isMutating}
                        >
                          <Plus className="w-4 h-4 mr-1" /> Add line
                        </Button>
                      </div>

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
                            <div className="md:col-span-2">
                              <DispensingMedicineField
                                index={index}
                                medItem={medItem}
                                medicines={medicines}
                                onMedicineChange={handleMedicationChange}
                              />
                            </div>

                            <DispensingKindField
                              index={index}
                              medItem={medItem}
                              medicines={medicines}
                              onMedicineChange={handleMedicationChange}
                            />

                            <div className="flex flex-col gap-1.5">
                              <Label className="text-xs font-semibold text-slate-500">
                                Quantity
                              </Label>
                              <Input
                                type="number"
                                value={medItem.quantity}
                                onChange={(e) =>
                                  handleMedicationChange(index, { quantity: e.target.value })
                                }
                                className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg"
                                placeholder="0"
                                disabled={isMutating}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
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
                        Confirm dispense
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
          {loading && dispensingHistory.length === 0 ? (
            <div className="flex justify-center py-12 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
          ) : (
            <DataTable columns={dispensingColumns} data={tableRows} pageSize={20} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}


