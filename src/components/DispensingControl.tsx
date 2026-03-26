import React, { useEffect, useMemo, useRef, useState } from "react";
import { useDismissOnPointerOutside } from "../hooks/useDismissOnPointerOutside";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { Badge } from "@ui/badge";
import { DataTable } from "@ui/data-table";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@ui/dialog";
import { Pill, Search, Plus, Loader2 } from "lucide-react";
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
} from "../store/slices/pharmacySlice";
import {
  fetchAdultPatients,
  fetchPediatricPatients,
} from "../store/slices/patientsSlice";
import { resolvePatientCode } from "../utils/patientDisplay";

type MedLine = {
  medicationId: string;
  quantity: string;
  medicationNameInput: string;
  showSuggestions: boolean;
};

function DispensingMedicineField({
  index,
  medItem,
  medicines,
  onMedicationChange,
}: {
  index: number;
  medItem: MedLine;
  medicines: Medicine[];
  onMedicationChange: (
    index: number,
    field: keyof MedLine,
    value: string | boolean
  ) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const listOpen =
    medItem.showSuggestions && Boolean(medItem.medicationNameInput);
  useDismissOnPointerOutside(listOpen, rootRef, () =>
    onMedicationChange(index, "showSuggestions", false)
  );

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
          value={medItem.medicationNameInput}
          onChange={(e) => {
            onMedicationChange(index, "medicationNameInput", e.target.value);
            onMedicationChange(index, "showSuggestions", true);
          }}
          onFocus={() => onMedicationChange(index, "showSuggestions", true)}
          className="pl-9 bg-white border-slate-200 rounded-lg"
          autoComplete="off"
        />
      </div>
      {listOpen && (
        <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
          {medicines
            .filter(
              (med) =>
                med.name
                  .toLowerCase()
                  .includes(medItem.medicationNameInput.toLowerCase()) ||
                med.batchNumber
                  .toLowerCase()
                  .includes(medItem.medicationNameInput.toLowerCase())
            )
            .map((med) => (
              <div
                key={med._id}
                className="p-3 cursor-pointer hover:bg-slate-50 border-b border-slate-50 last:border-0 flex justify-between items-center"
                onMouseDown={() => {
                  onMedicationChange(index, "medicationId", med._id);
                  onMedicationChange(index, "medicationNameInput", med.name);
                  onMedicationChange(index, "showSuggestions", false);
                }}
              >
                <span className="font-medium text-slate-900">{med.name}</span>
                <Badge variant="secondary">Stock: {med.stock}</Badge>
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
      medicationId: "",
      quantity: "",
      medicationNameInput: "",
      showSuggestions: false,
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
        rows.map((r) => ({ ...r, showSuggestions: false }))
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
    field: keyof MedLine,
    value: string | boolean
  ) => {
    const list = [...medsToDispense];
    list[index] = { ...list[index], [field]: value };
    setMedsToDispense(list);
  };

  const handleAddMedicationField = () => {
    setMedsToDispense([
      ...medsToDispense,
      {
        medicationId: "",
        quantity: "",
        medicationNameInput: "",
        showSuggestions: false,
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
      if (!line.medicationId || Number.isNaN(qty) || qty <= 0) {
        toast.error("Each line needs a medicine and valid quantity");
        return;
      }
    }

    try {
      setIsMutating(true);
      await runWithToast(async () => {
        for (const line of medsToDispense) {
        const qty = parseInt(line.quantity, 10);
        const med = medicines.find((m) => m._id === line.medicationId);
        await dispatch(
          dispenseMedicine({
            patientId: selectedPatientId,
            patientName,
            patientCode: selectedPatient?.patientCode,
            medicineId: line.medicationId,
            quantity: qty,
            dosage: med?.dosage ?? "",
            instructions: "As directed",
          })
        ).unwrap();
        }
      }, {
        loading: "Dispensing medicines...",
        success: "Dispensed",
        error: "Dispense failed — check stock",
      });
      setIsDispenseDialogOpen(false);
      setSelectedPatientId("");
      setMedsToDispense([
        {
          medicationId: "",
          quantity: "",
          medicationNameInput: "",
          showSuggestions: false,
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
        medicineName: r.medicineName,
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
      key: "medicineName",
      header: "Medication",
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
      <Card className="border-slate-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-white border-b border-slate-100 px-6 py-5">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-xl font-bold text-slate-900">
                Dispensing
              </CardTitle>
              <p className="text-sm text-slate-500 mt-1">
                History from the pharmacy API
              </p>
            </div>
            {canEdit && (
            <Dialog
              open={isDispenseDialogOpen}
              onOpenChange={setIsDispenseDialogOpen}
            >
              <DialogTrigger asChild>
                <Button className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200">
                  <Plus className="w-4 h-4 mr-2" /> Dispense medicine
                </Button>
              </DialogTrigger>
              <DialogContent className="fixed inset-0 w-screen h-screen max-w-none rounded-none bg-slate-50/95 backdrop-blur-sm p-0 flex items-center justify-center z-50">
                <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
                  <DialogHeader className="px-8 py-6 border-b border-slate-100 bg-white items-center">
                    <div className="p-3 bg-green-50 rounded-full mb-2">
                      <Pill className="w-6 h-6 text-primary" />
                    </div>
                    <DialogTitle className="text-2xl font-bold text-slate-900">
                      Dispense medicine
                    </DialogTitle>
                    <DialogDescription className="text-center text-slate-500">
                      Select patient and medicines from inventory.
                    </DialogDescription>
                  </DialogHeader>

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
                        <h3 className="text-base font-semibold text-slate-900">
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
                          className="flex flex-col gap-4 border border-slate-200 bg-slate-50/50 p-5 rounded-xl"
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

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <DispensingMedicineField
                              index={index}
                              medItem={medItem}
                              medicines={medicines}
                              onMedicationChange={handleMedicationChange}
                            />

                            <div className="flex flex-col gap-1.5">
                              <Label className="text-xs font-semibold text-slate-500">
                                Quantity
                              </Label>
                              <Input
                                type="number"
                                value={medItem.quantity}
                                onChange={(e) =>
                                  handleMedicationChange(
                                    index,
                                    "quantity",
                                    e.target.value
                                  )
                                }
                                className="bg-white border-slate-200 rounded-lg"
                                placeholder="0"
                                disabled={isMutating}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </form>

                  <DialogFooter className="p-6 bg-slate-50 border-t border-slate-100">
                    <div className="flex gap-4 w-full">
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1 h-12 bg-white border-slate-200"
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
                  </DialogFooter>
                </div>
              </DialogContent>
            </Dialog>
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


