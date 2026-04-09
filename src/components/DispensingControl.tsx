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
import { Pill, Search, Plus, Loader2, X, Pencil, Trash2 } from "lucide-react";
import { PatientSelectCombobox } from "@ui/patient-select-combobox";
import { toast } from "sonner";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import {
  fetchDispensingHistory,
  fetchMedicines,
  dispenseMedicine,
  updateDispensing,
  deleteDispensing,
  type Medicine,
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
          onFocus={() => onMedicineChange(index, { showMedicineSuggestions: true })}
          className="pl-9 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg"
          autoComplete="off"
        />
      </div>
      {listOpen && (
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
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onMedicineChange(index, {
                    medicineId: med._id,
                    medicineNameInput: med.name,
                    showMedicineSuggestions: false,
                    kindId: "",
                    kindNameInput: "",
                  });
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
            ))}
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
          onFocus={() => onMedicineChange(index, { showKindSuggestions: true })}
          className="pl-9 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-lg"
          autoComplete="off"
          disabled={!medItem.medicineId}
        />
      </div>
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
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onMedicineChange(index, {
                    kindId: kind._id,
                    kindNameInput: kind.kindName,
                    showKindSuggestions: false,
                  });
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
            ))}
        </div>
      )}
    </div>
  );
}

export function DispensingControl() {
  const dispatch = useAppDispatch();
  const canEdit = useCanEdit();
  const { dispensingHistory, dispensingPagination, medicines, loading } = useAppSelector(
    (s) => s.pharmacy
  );
  const { adultPatients, pediatricPatients } = useAppSelector(
    (s) => s.patients
  );

  const [isDispenseDialogOpen, setIsDispenseDialogOpen] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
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

  const DISPENSING_PAGE_SIZE = 50;

  useEffect(() => {
    dispatch(fetchDispensingHistory({ page: historyPage, limit: DISPENSING_PAGE_SIZE, search: searchTerm }));
  }, [dispatch, historyPage, searchTerm]);

  useEffect(() => {
    setHistoryPage(1);
  }, [searchTerm]);

  useEffect(() => {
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
      dispatch(fetchDispensingHistory({ page: historyPage, limit: DISPENSING_PAGE_SIZE, search: searchTerm }));
      dispatch(fetchMedicines());
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleEditDispensing = async (
    dispensingId: string,
    currentQuantity: number,
    currentNotes?: string,
  ) => {
    const next = window.prompt(
      "Enter new quantity:",
      String(currentQuantity),
    );
    if (next === null) return;
    const quantity = Number(next);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error("Invalid quantity");
      return;
    }
    const notes = window.prompt("Edit notes (optional):", currentNotes ?? "");
    try {
      setIsMutating(true);
      await runWithToast(
        async () => {
          await dispatch(
            updateDispensing({
              dispensingId,
              quantity,
              notes: notes ?? undefined,
            }),
          ).unwrap();
          await dispatch(
            fetchDispensingHistory({ page: historyPage, limit: DISPENSING_PAGE_SIZE, search: searchTerm }),
          ).unwrap();
          await dispatch(fetchMedicines()).unwrap();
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
          await dispatch(deleteDispensing(dispensingId)).unwrap();
          await dispatch(
            fetchDispensingHistory({ page: historyPage, limit: DISPENSING_PAGE_SIZE, search: searchTerm }),
          ).unwrap();
          await dispatch(fetchMedicines()).unwrap();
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

  const tableRows = useMemo(() => {
    const groupedOrders = new Map<
      string,
      {
        patientCode: string;
        patientName: string;
        dispensedAt: string;
        medications: Array<{
          dispensingId: string;
          medicineName: string;
          kindName: string;
          quantity: number;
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
      const orderKey = `${record.patientId || record.patientName}__${record.dispensedAt}`;
      const existingOrder = groupedOrders.get(orderKey);

      const medicationLine = {
        dispensingId: record._id,
        medicineName: record.medicineName || "Unknown medicine",
        kindName: record.kindName || "Unknown kind",
        quantity: record.quantity,
        notes: record.notes,
      };

      if (existingOrder) {
        existingOrder.medications.push(medicationLine);
      } else {
        groupedOrders.set(orderKey, {
          patientCode,
          patientName: record.patientName,
          dispensedAt: record.dispensedAt,
          medications: [medicationLine],
        });
      }
    });

    return Array.from(groupedOrders.values()).map((order) => ({
      ...order,
      medicationsText: order.medications
        .map((line) => `${line.medicineName} - ${line.kindName} x ${line.quantity}`)
        .join(", "),
    }));
  }, [dispensingHistory, adultPatients, pediatricPatients]);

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
            medicineName: string;
            kindName: string;
            quantity: number;
            notes?: string;
          }>;
        }
      ) => (
        <div className="flex flex-col gap-1">
          {row.medications.map((line, index) => (
            <div key={`${line.dispensingId}-${index}`} className="flex items-center gap-2">
              <Badge variant="secondary" className="text-xs w-fit">
                {line.medicineName} - {line.kindName} × {line.quantity}
              </Badge>
              {canEdit && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() =>
                      handleEditDispensing(
                        line.dispensingId,
                        line.quantity,
                        line.notes,
                      )
                    }
                    disabled={isMutating}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-red-600 hover:text-red-700"
                    onClick={() => handleDeleteDispensing(line.dispensingId)}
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
                      <PatientSelectCombobox
                        id="patient-select"
                        value={selectedPatientId}
                        onValueChange={setSelectedPatientId}
                        options={patientOptions}
                        disabled={isMutating}
                        placeholder="Select patient…"
                        triggerClassName="h-12 bg-slate-50 border-slate-200 rounded-xl"
                      />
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
            <DataTable
              columns={dispensingColumns}
              data={tableRows}
              pageSize={DISPENSING_PAGE_SIZE}
              searchable
              manualPagination
              currentPage={dispensingPagination.page || historyPage}
              totalPages={dispensingPagination.pages || 1}
              totalItems={dispensingPagination.total || tableRows.length}
              onPageChange={(page) => setHistoryPage(page)}
              searchValue={searchTerm}
              onSearchChange={setSearchTerm}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}


