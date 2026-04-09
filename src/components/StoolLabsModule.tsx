import React, { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import { resolvePatientCode } from "../utils/patientDisplay";
import { formatLocalDateTime } from "../utils/dateTime";
import type { LabTest } from "../store/slices/labsSlice";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import {
  fetchRecentLabTests,
  fetchLabStatistics,
  createLabTest,
  updateLabTest,
} from "../store/slices/labsSlice";
import {
  fetchAdultPatients,
  fetchPediatricPatients,
} from "../store/slices/patientsSlice";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Badge } from "@ui/badge";
import { DataTable } from "@ui/data-table";
import { Button } from "@ui/button";
import {
    Drawer,
    DrawerTrigger,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    DrawerDescription,
    DrawerFooter,
} from "@ui/drawer";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { RadioGroup, RadioGroupItem } from "@ui/radio-group";
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectContent,
    SelectItem,
} from "@ui/select";
import { PatientSelectCombobox } from "@ui/patient-select-combobox";
import ValueSelector from "@ui/ValueSelector";

interface StoolLabsModuleProps {
    activeLabSection?: string;
}

// Pre-defined options for stool fields
const stoolConsistencies = ["Formed", "Semi formed", "Loose"];
const absentPresentOptions = ["-ve", "+ve", "Absent", "Present"];
const stoolColours = ["Brown", "Pale", "Black", "Green", "Red"];
const stoolOdours = ["Normal", "Foul", "Pungent"];
const stoolWBCsRBCsOptions = ["0-10/HPF", "0-5/HPF", "Present", "Absent"];

export function StoolLabsModule({ activeLabSection }: StoolLabsModuleProps) {
    const dispatch = useAppDispatch();
    const canEdit = useCanEdit();
    const { recentTests, loading: labsLoading } = useAppSelector((s) => s.labs);
    const { adultPatients, pediatricPatients } = useAppSelector((s) => s.patients);
    const [searchTerm, setSearchTerm] = useState("");

    useEffect(() => {
        dispatch(fetchRecentLabTests({ search: searchTerm }));
        dispatch(fetchLabStatistics());
        dispatch(fetchAdultPatients({ page: 1, limit: 500 }));
        dispatch(fetchPediatricPatients({ page: 1, limit: 500 }));
    }, [dispatch, searchTerm]);

    const patientOptions = useMemo(
        () => [
            ...adultPatients.map((p) => ({
                id: p._id,
                label: `${p.patientName} (${p.patientCode})`,
            })),
            ...pediatricPatients.map((p) => ({
                id: p._id,
                label: `${p.patientName} (${p.patientCode})`,
            })),
        ],
        [adultPatients, pediatricPatients]
    );

    const filteredPatients = useMemo(
        () =>
            recentTests
                .filter((t) => t.testType === "stool")
                .map((t) => {
                    const lt = t as LabTest;
                    return {
                        testId: t._id,
                        patientCode: resolvePatientCode(
                            t.patientId,
                            adultPatients,
                            pediatricPatients,
                            lt.patientCode
                        ),
                        name: t.patientName,
                        patientId: t.patientId,
                        time: formatLocalDateTime(lt.testDate || lt.createdAt),
                        stool: t.status,
                        raw: lt,
                    };
                }),
        [recentTests, adultPatients, pediatricPatients]
    );

    // Stool Test Dialog States
    const [isStoolDialogOpen, setIsStoolDialogOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [editingTestId, setEditingTestId] = useState<string | null>(null);
    const [stoolPatientId, setStoolPatientId] = useState("");
    const [stoolPatientName, setStoolPatientName] = useState("");
    // Physical data
    const [stoolConsistency, setStoolConsistency] = useState("");
    const [stoolBlood, setStoolBlood] = useState("");
    const [stoolMucus, setStoolMucus] = useState("");
    const [stoolColor, setStoolColor] = useState("");
    const [stoolWorm, setStoolWorm] = useState("");
    const [stoolOdour, setStoolOdour] = useState("");
    // Microscopic data
    const [stoolFasciola, setStoolFasciola] = useState("");
    const [stoolSchMansoni, setStoolSchMansoni] = useState("");
    const [stoolHNana, setStoolHNana] = useState("");
    const [stoolTinea, setStoolTinea] = useState("");
    const [stoolAscaris, setStoolAscaris] = useState("");
    const [stoolTTrichuria, setStoolTTrichuria] = useState("");
    const [stoolHookWorm, setStoolHookWorm] = useState("");
    const [stoolEntrobious, setStoolEntrobious] = useState("");
    const [stoolEColi, setStoolEColi] = useState("");
    const [stoolEHistolitica, setStoolEHistolitica] = useState("");
    const [stoolGiardiaMicro, setStoolGiardiaMicro] = useState("");
    const [stoolStrongyloidesLarvae, setStoolStrongyloidesLarvae] = useState("");
    const [stoolGiardiaTrophozoite, setStoolGiardiaTrophozoite] = useState("");
    const [stoolEHistoliticaTrophozoite, setStoolEHistoliticaTrophozoite] = useState("");
    const [stoolBlastocystHominis, setStoolBlastocystHominis] = useState("");
    const [stoolCandidaAlbicans, setStoolCandidaAlbicans] = useState("");
    const [stoolWBCs, setStoolWBCs] = useState("");
    const [stoolRBCs, setStoolRBCs] = useState("");
    const [stoolHPylori, setStoolHPylori] = useState("");

    const handleSubmitStool = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!stoolPatientId) {
            toast.error("Select a patient");
            return;
        }
        setIsSubmitting(true);
        try {
            const p = [...adultPatients, ...pediatricPatients].find(
                (x) => x._id === stoolPatientId
            );
            await runWithToast(
              () => dispatch(
                editingTestId
                  ? updateLabTest({
                      id: editingTestId,
                      testData: {
                        patientId: stoolPatientId,
                        patientName: stoolPatientName || "Patient",
                        patientCode: p?.patientCode,
                        status: "completed",
                        stoolAnalysis: {
                            color: stoolColor || undefined,
                            consistency: stoolConsistency || undefined,
                            mucus: stoolMucus === "Present",
                            blood: stoolBlood === "Present" || stoolBlood === "+ve",
                            parasites: [
                                stoolFasciola,
                                stoolSchMansoni,
                                stoolAscaris,
                            ]
                                .filter(Boolean)
                                .join(", ") || undefined,
                        },
                      },
                    })
                  : createLabTest({
                    patientId: stoolPatientId,
                    patientName: stoolPatientName || "Patient",
                    patientCode: p?.patientCode,
                    testType: "stool",
                    status: "completed",
                    stoolAnalysis: {
                        color: stoolColor || undefined,
                        consistency: stoolConsistency || undefined,
                        mucus: stoolMucus === "Present",
                        blood: stoolBlood === "Present" || stoolBlood === "+ve",
                        parasites: [
                            stoolFasciola,
                            stoolSchMansoni,
                            stoolAscaris,
                        ]
                            .filter(Boolean)
                            .join(", ") || undefined,
                    },
                }),
              ).unwrap(),
              {
                loading: editingTestId ? "Updating stool lab..." : "Saving stool lab...",
                success: editingTestId ? "Stool lab updated" : "Stool lab saved",
                error: editingTestId ? "Failed to update" : "Failed to save",
              },
            );
            dispatch(fetchRecentLabTests());
        } catch {
            return;
        } finally {
            setIsSubmitting(false);
        }
        setIsStoolDialogOpen(false);
        setEditingTestId(null);
        setStoolPatientId("");
        setStoolPatientName("");
        setStoolConsistency("");
        setStoolBlood("");
        setStoolMucus("");
        setStoolColor("");
        setStoolWorm("");
        setStoolOdour("");
        setStoolFasciola("");
        setStoolSchMansoni("");
        setStoolHNana("");
        setStoolTinea("");
        setStoolAscaris("");
        setStoolTTrichuria("");
        setStoolHookWorm("");
        setStoolEntrobious("");
        setStoolEColi("");
        setStoolEHistolitica("");
        setStoolGiardiaMicro("");
        setStoolStrongyloidesLarvae("");
        setStoolGiardiaTrophozoite("");
        setStoolEHistoliticaTrophozoite("");
        setStoolBlastocystHominis("");
        setStoolCandidaAlbicans("");
        setStoolWBCs("");
        setStoolRBCs("");
        setStoolHPylori("");
    };

    const handleRowClick = (row: { testId?: string; raw?: LabTest }) => {
        if (!canEdit || !row.testId || !row.raw) return;
        const test = row.raw;
        setEditingTestId(row.testId);
        setIsStoolDialogOpen(true);
        setStoolPatientId(test.patientId ?? "");
        setStoolPatientName(test.patientName ?? "");
        setStoolColor(test.stoolAnalysis?.color ?? "");
        setStoolConsistency(test.stoolAnalysis?.consistency ?? "");
        setStoolMucus(test.stoolAnalysis?.mucus ? "Present" : "");
        setStoolBlood(test.stoolAnalysis?.blood ? "Present" : "");
    };

    const renderLabStatusBadge = (value: string) => {
        if (value === "in" || value === "pending") {
            return <Badge variant="default" className="bg-red-500 hover:bg-red-500">In</Badge>;
        }
        if (value === "out" || value === "completed") {
            return <Badge variant="default" className="bg-green-500 hover:bg-green-500">Out</Badge>;
        }
        return <Badge variant="outline">{value}</Badge>;
    };

    const getDynamicLabColumns = () => {
        const commonColumns = [
            {
                key: 'patientCode',
                header: 'Patient code',
                width: 'w-40',
                render: (value: string) => (
                    <span className="font-mono text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded font-medium whitespace-nowrap">{value}</span>
                )
            },
            {
                key: 'name',
                header: 'Name',
                width: 'w-48',
                render: (value: string) => (
                    <span className="font-medium text-sm text-slate-900">{value}</span>
                )
            },
        ];

        return [
            ...commonColumns,
            {
                key: 'stool',
                header: 'Stool',
                width: 'w-16 text-center',
                render: (value: string) => renderLabStatusBadge(value)
            },
            {
                key: 'time',
                header: 'Time',
                width: 'w-48',
                render: (value: string) => (
                    <span className="text-xs text-slate-600 whitespace-nowrap">{value}</span>
                )
            },
        ];
    };

    const labColumns = getDynamicLabColumns();

    const getLabSectionTitle = (section: string | undefined) => {
        if (!section || section === "labs") {
            return "Labs";
        }
        const sectionName = section.replace("labs-", "").replace(/_/g, ' ');
        return `${sectionName.charAt(0).toUpperCase() + sectionName.slice(1)} Lab`;
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
        <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className="bg-white border-b border-slate-100 [.border-b]:pb-6 py-5">
                <div>
                    <CardTitle className="text-xl font-bold text-slate-900">
                        {getLabSectionTitle(activeLabSection)}
                    </CardTitle>
                    <p className="text-sm text-slate-500 mt-1">Manage lab requests and results status</p>
                </div>
                <CardAction className="self-center">
                    {canEdit ? (
                    <Drawer direction="bottom" open={isStoolDialogOpen} onOpenChange={setIsStoolDialogOpen}>
                    <DrawerTrigger asChild>
                        <Button className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200">
                          Add Patient to Stool Lab
                        </Button>
                    </DrawerTrigger>
                    <DrawerContent fullscreen className="p-0 gap-0">
                        <div className="w-full h-full bg-white dark:bg-slate-900 overflow-y-auto">
                        <DrawerHeader className="px-4 md:px-6">
                            <div className="w-full flex justify-end">
                                <Button variant="ghost" size="icon" onClick={() => setIsStoolDialogOpen(false)}>
                                    <X className="w-5 h-5" />
                                </Button>
                            </div>
                            <DrawerTitle>{editingTestId ? "Edit Stool Lab" : "Add Patient to Stool Lab"}</DrawerTitle>
                            <DrawerDescription>
                                Enter patient details and assign their stool lab status.
                            </DrawerDescription>
                        </DrawerHeader>
                        <form onSubmit={handleSubmitStool} className="w-full px-4 md:px-6 pb-6">
                            <div className="grid gap-4 py-4 w-full">
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Patient</Label>
                                    <PatientSelectCombobox
                                        value={stoolPatientId}
                                        onValueChange={(id) => {
                                            setStoolPatientId(id);
                                            const p = [...adultPatients, ...pediatricPatients].find(
                                                (x) => x._id === id
                                            );
                                            if (p) setStoolPatientName(p.patientName);
                                        }}
                                        options={patientOptions}
                                        placeholder="Select patient"
                                        triggerClassName="flex-1"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label htmlFor="stool-patient-name" className="text-left w-40">
                                        Display name
                                    </Label>
                                    <Input
                                        id="stool-patient-name"
                                        value={stoolPatientName}
                                        onChange={(e) => setStoolPatientName(e.target.value)}
                                        className="flex-1"
                                    />
                                </div>

                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Consistency</Label>
                                    <Select value={stoolConsistency} onValueChange={setStoolConsistency}>
                                        <SelectTrigger className="flex-1">
                                            <SelectValue placeholder="Select consistency" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {stoolConsistencies.map((consistency) => (
                                                <SelectItem key={consistency} value={consistency}>{consistency}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Blood</Label>
                                    <Select value={stoolBlood} onValueChange={setStoolBlood}>
                                        <SelectTrigger className="flex-1">
                                            <SelectValue placeholder="Select blood status" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {absentPresentOptions.map((option) => (
                                                <SelectItem key={option} value={option}>{option}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Mucus</Label>
                                    <Select value={stoolMucus} onValueChange={setStoolMucus}>
                                        <SelectTrigger className="flex-1">
                                            <SelectValue placeholder="Select mucus status" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {absentPresentOptions.map((option) => (
                                                <SelectItem key={option} value={option}>{option}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Color</Label>
                                    <Select value={stoolColor} onValueChange={setStoolColor}>
                                        <SelectTrigger className="flex-1">
                                            <SelectValue placeholder="Select color" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {stoolColours.map((color) => (
                                                <SelectItem key={color} value={color}>{color}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Worm</Label>
                                    <Select value={stoolWorm} onValueChange={setStoolWorm}>
                                        <SelectTrigger className="flex-1">
                                            <SelectValue placeholder="Select worm status" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {absentPresentOptions.map((option) => (
                                                <SelectItem key={option} value={option}>{option}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Odour</Label>
                                    <Select value={stoolOdour} onValueChange={setStoolOdour}>
                                        <SelectTrigger className="flex-1">
                                            <SelectValue placeholder="Select odour" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {stoolOdours.map((odour) => (
                                                <SelectItem key={odour} value={odour}>{odour}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Fasciola</Label>
                                    <ValueSelector />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Sch. Mansoni</Label>
                                    <ValueSelector />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">H. Nana</Label>
                                    <ValueSelector />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Tinea</Label>
                                    <ValueSelector />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Ascaris</Label>
                                    <ValueSelector />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">T. Trichuria</Label>
                                    <ValueSelector />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Hook Worm</Label>
                                    <ValueSelector />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Entrobious</Label>
                                    <ValueSelector
                                        value={stoolEntrobious}
                                        onValueChange={setStoolEntrobious}
                                        className="flex-1"
                                        groupName="stool-entrobious"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">E. Coli</Label>
                                    <ValueSelector
                                        value={stoolEColi}
                                        onValueChange={setStoolEColi}
                                        className="flex-1"
                                        groupName="stool-e-coli"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">E. Histolitica</Label>
                                    <ValueSelector
                                        value={stoolEHistolitica}
                                        onValueChange={setStoolEHistolitica}
                                        className="flex-1"
                                        groupName="stool-e-histolitica"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Giardia Micro</Label>
                                    <ValueSelector
                                        value={stoolGiardiaMicro}
                                        onValueChange={setStoolGiardiaMicro}
                                        className="flex-1"
                                        groupName="stool-giardia-micro"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Strongyloides Larvae</Label>
                                    <ValueSelector
                                        value={stoolStrongyloidesLarvae}
                                        onValueChange={setStoolStrongyloidesLarvae}
                                        className="flex-1"
                                        groupName="stool-strongyloides-larvae"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Giardia Trophozoite</Label>
                                    <ValueSelector
                                        value={stoolGiardiaTrophozoite}
                                        onValueChange={setStoolGiardiaTrophozoite}
                                        className="flex-1"
                                        groupName="stool-giardia-trophozoite"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">E. Histolitica Trophozoite</Label>
                                    <ValueSelector
                                        value={stoolEHistoliticaTrophozoite}
                                        onValueChange={setStoolEHistoliticaTrophozoite}
                                        className="flex-1"
                                        groupName="stool-e-histolitica-trophozoite"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Blastocyst Hominis</Label>
                                    <ValueSelector
                                        value={stoolBlastocystHominis}
                                        onValueChange={setStoolBlastocystHominis}
                                        className="flex-1"
                                        groupName="stool-blastocyst-hominis"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Candida Albicans</Label>
                                    <ValueSelector
                                        value={stoolCandidaAlbicans}
                                        onValueChange={setStoolCandidaAlbicans}
                                        className="flex-1"
                                        groupName="stool-candida-albicans"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">WBCs</Label>
                                    <ValueSelector
                                        value={stoolWBCs}
                                        onValueChange={setStoolWBCs}
                                        className="flex-1"
                                        groupName="stool-wbcs"
                                    />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">RBCs</Label>
                                    <ValueSelector
                                        value={stoolRBCs}
                                        onValueChange={setStoolRBCs}
                                        className="flex-1"
                                        groupName="stool-rbcs"
                                    />
                                </div>

                            </div>
                            <DrawerFooter className="gap-2 sm:justify-end">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setIsStoolDialogOpen(false);
                                        setEditingTestId(null);
                                    }}
                                    disabled={isSubmitting}
                                >
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={isSubmitting}>
                                    {editingTestId ? "Update lab" : "Save changes"}
                                </Button>
                            </DrawerFooter>
                        </form>
                        </div>
                    </DrawerContent>
                    </Drawer>
                    ) : null}
                </CardAction>
            </CardHeader>
            <CardContent className="p-0">
                {labsLoading && filteredPatients.length === 0 ? (
                    <div className="flex justify-center py-12 text-slate-500">
                        <Loader2 className="w-8 h-8 animate-spin" />
                    </div>
                ) : (
                    <DataTable
                        columns={labColumns}
                        data={filteredPatients}
                        searchValue={searchTerm}
                        onSearchChange={setSearchTerm}
                        onRowClick={canEdit ? handleRowClick : undefined}
                    />
                )}
            </CardContent>
        </Card>
        </div>
    );
}


