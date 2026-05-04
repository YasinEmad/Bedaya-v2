import React, { useState, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import { useFormTelemetry } from "../lib/formTelemetry";
import { createLabTestApi, updateLabTestApi } from "../lib/labsApi";
import {
  queryKeys,
  type LabsStatusFilter,
  useAdultPatientsQuery,
  usePediatricPatientsQuery,
  useRecentLabTestsQuery,
} from "../lib/queries";
import type { LabTest } from "../lib/types/domain";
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
import { Separator } from "@ui/separator";
import { Loader2, X } from "lucide-react";
import { resolvePatientCode } from "../utils/patientDisplay";
import { formatLocalDateTime } from "../utils/dateTime";
interface BloodLabsModuleProps {
    activeLabSection?: string;
}

// Helper options for common results
const defaultBloodResultOptions = ["Normal", "Abnormal", "Not Done"];
const absentPresentOptions = ["-ve", "+ve", "Absent", "Present", "Not Done"];

function num(s: string): number | undefined {
    const x = parseFloat(s);
    return Number.isFinite(x) ? x : undefined;
}

export function BloodLabsModule({ activeLabSection }: BloodLabsModuleProps) {
    const queryClient = useQueryClient();
    const canEdit = useCanEdit();
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState<LabsStatusFilter>("in");
    const recentLabsQuery = useRecentLabTestsQuery({
      page: 1,
      limit: 500,
      search: searchTerm,
      testType: "blood",
      includeFinished: false,
      statusFilter,
    });
    const bloodStatusOptionsQuery = useRecentLabTestsQuery({
      page: 1,
      limit: 500,
      search: "",
      testType: "blood",
      includeFinished: false,
      statusFilter: "all",
    });
    const recentTests = recentLabsQuery.data?.data ?? [];
    const bloodStatusOptionsTests = bloodStatusOptionsQuery.data?.data ?? [];
    const labsTableLoading = recentLabsQuery.isLoading;
    const labsTableRefreshing =
      recentLabsQuery.isFetching && !recentLabsQuery.isLoading && Boolean(recentLabsQuery.data);

    const [isBloodDialogOpen, setIsBloodDialogOpen] = useState(false);
    const { markSubmitted: markBloodSubmitted } = useFormTelemetry(
      "enter-blood-results",
      "Enter Blood Lab Results",
      isBloodDialogOpen,
    );
    const adultPatientsQ = useAdultPatientsQuery({
      page: 1,
      limit: 500,
      search: "",
      enabled: isBloodDialogOpen,
    });
    const pedPatientsQ = usePediatricPatientsQuery({
      page: 1,
      limit: 500,
      search: "",
      enabled: isBloodDialogOpen,
    });
    const adultPatients = adultPatientsQ.data?.data ?? [];
    const pediatricPatients = pedPatientsQ.data?.data ?? [];
    const existingBloodByPatient = useMemo(() => {
        const map = new Map<string, LabTest>();
        for (const test of bloodStatusOptionsTests) {
            if (test.testType !== "blood" || !test.patientId) continue;
            const prev = map.get(test.patientId);
            const ts = test.testDate || test.createdAt || "";
            const prevTs = prev ? (prev.testDate || prev.createdAt || "") : "";
            if (!prev || ts > prevTs) map.set(test.patientId, test);
        }
        return map;
    }, [bloodStatusOptionsTests]);

    const patientOptions = useMemo(
        () => [
            ...adultPatients
                .filter((p) => existingBloodByPatient.get(p._id)?.status === "in")
                .map((p) => ({
                id: p._id,
                label: `${p.patientName} (${p.patientCode})`,
                badgeLabel: existingBloodByPatient.has(p._id) ? "Existing" : undefined,
            })),
            ...pediatricPatients
                .filter((p) => existingBloodByPatient.get(p._id)?.status === "in")
                .map((p) => ({
                id: p._id,
                label: `${p.patientName} (${p.patientCode})`,
                badgeLabel: existingBloodByPatient.has(p._id) ? "Existing" : undefined,
            })),
        ],
        [adultPatients, existingBloodByPatient, pediatricPatients]
    );

    const filteredPatients = useMemo(
        () =>
            recentTests
                .filter((t) => t.testType === "blood")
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
                        blood: t.status,
                        raw: lt,
                    };
                }),
        [recentTests, adultPatients, pediatricPatients]
    );

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [editingTestId, setEditingTestId] = useState<string | null>(null);
    const [bloodPatientId, setBloodPatientId] = useState("");

    // Test name
    const [cbc, setCbc] = useState("");
    const [esr, setEsr] = useState("");
    const [wbcs, setWbcs] = useState("");
    const [lymphocytesHash, setLymphocytesHash] = useState("");
    const [midRangeHash, setMidRangeHash] = useState("");
    const [granulocytesHash, setGranulocytesHash] = useState("");
    const [lymphocytesPercentage, setLymphocytesPercentage] = useState("");
    const [midRangePercentage, setMidRangePercentage] = useState("");
    const [granulocytesPercentage, setGranulocytesPercentage] = useState("");
    const [rbcs, setRbcs] = useState("");
    const [hemoglobin, setHemoglobin] = useState("");
    const [hematocrit, setHematocrit] = useState("");
    const [mcv, setMcv] = useState("");
    const [mch, setMch] = useState("");
    const [mchc, setMchc] = useState("");
    const [rdwCv, setRdwCv] = useState("");
    const [rdwSd, setRdwSd] = useState("");
    const [platelets, setPlatelets] = useState("");
    const [mpv, setMpv] = useState("");
    const [pdw, setPdw] = useState("");
    const [pct, setPct] = useState("");
    const [pLcc, setPLcc] = useState("");
    const [pLcr, setPLcr] = useState("");

    // Liver Function tests
    const [altGpt, setAltGpt] = useState("");
    const [astGot, setAstGot] = useState("");
    const [alkalinePhosphatase, setAlkalinePhosphatase] = useState("");
    const [albumin, setAlbumin] = useState("");
    const [totalBilirubin, setTotalBilirubin] = useState("");
    const [directBilirubin, setDirectBilirubin] = useState("");

    // Coagulation Tests
    const [ptInr, setPtInr] = useState("");
    const [ptTime, setPtTime] = useState("");
    const [ptPercentage, setPtPercentage] = useState("");
    const [ptt, setPtt] = useState("");

    // Kidney Function Tests
    const [creatinine, setCreatinine] = useState("");
    const [urea, setUrea] = useState("");
    const [uricAcid, setUricAcid] = useState("");

    // Lipid Profile
    const [cholesterol, setCholesterol] = useState("");
    const [tg, setTg] = useState("");
    const [hdl, setHdl] = useState("");
    const [ldl, setLdl] = useState("");

    // Ions
    const [kPlus, setKPlus] = useState("");
    const [caPlusPlus, setCaPlusPlus] = useState("");
    const [naPlus, setNaPlus] = useState("");

    // Glucose
    const [glucoseRandom, setGlucoseRandom] = useState("");
    const [glucoseFasting, setGlucoseFasting] = useState("");
    const [glucosePostPrandial, setGlucosePostPrandial] = useState("");
    const [hba1c, setHba1c] = useState("");

    // Others
    const [hbv, setHbv] = useState("");
    const [hcv, setHcv] = useState("");
    const [alfaFetoprotein, setAlfaFetoprotein] = useState("");
    const [psa, setPsa] = useState("");
    const [bHcg, setBHcg] = useState("");
    const [antiD, setAntiD] = useState("");
    const [rheumatoidFactor, setRheumatoidFactor] = useState("");
    const [asot, setAsot] = useState("");
    const [crp, setCrp] = useState("");
    const getBloodSnapshotFromForm = () => ({
        wbcs,
        rbcs,
        hemoglobin,
        hematocrit,
        platelets,
        granulocytesHash,
        lymphocytesPercentage,
        midRangePercentage,
        granulocytesPercentage,
        altGpt,
        astGot,
        alkalinePhosphatase,
        albumin,
        totalBilirubin,
        directBilirubin,
        creatinine,
        urea,
        cholesterol,
        hdl,
        ldl,
        tg,
        esr,
        crp,
        glucoseRandom,
        hba1c,
    });
    const getBloodSnapshotFromTest = (test: LabTest) => ({
        wbcs: test.CBC?.WBCs !== undefined ? String(test.CBC.WBCs) : "",
        rbcs: test.CBC?.RBCs !== undefined ? String(test.CBC.RBCs) : "",
        hemoglobin: test.CBC?.hemoglobin !== undefined ? String(test.CBC.hemoglobin) : "",
        hematocrit: test.CBC?.hematocrit !== undefined ? String(test.CBC.hematocrit) : "",
        platelets: test.CBC?.platelets !== undefined ? String(test.CBC.platelets) : "",
        granulocytesHash: test.CBC?.neutrophils !== undefined ? String(test.CBC.neutrophils) : "",
        lymphocytesPercentage: test.CBC?.lymphocytes !== undefined ? String(test.CBC.lymphocytes) : "",
        midRangePercentage: test.CBC?.eosinophils !== undefined ? String(test.CBC.eosinophils) : "",
        granulocytesPercentage: test.CBC?.monocytes !== undefined ? String(test.CBC.monocytes) : "",
        altGpt: test.LFT?.ALT !== undefined ? String(test.LFT.ALT) : "",
        astGot: test.LFT?.AST !== undefined ? String(test.LFT.AST) : "",
        alkalinePhosphatase: test.LFT?.ALP !== undefined ? String(test.LFT.ALP) : "",
        albumin: test.LFT?.albumin !== undefined ? String(test.LFT.albumin) : "",
        totalBilirubin: test.LFT?.totalBilirubin !== undefined ? String(test.LFT.totalBilirubin) : "",
        directBilirubin: test.LFT?.directBilirubin !== undefined ? String(test.LFT.directBilirubin) : "",
        creatinine: test.RFT?.creatinine !== undefined ? String(test.RFT.creatinine) : "",
        urea: test.RFT?.urea !== undefined ? String(test.RFT.urea) : "",
        cholesterol: test.lipidProfile?.totalCholesterol !== undefined ? String(test.lipidProfile.totalCholesterol) : "",
        hdl: test.lipidProfile?.HDL !== undefined ? String(test.lipidProfile.HDL) : "",
        ldl: test.lipidProfile?.LDL !== undefined ? String(test.lipidProfile.LDL) : "",
        tg: test.lipidProfile?.triglycerides !== undefined ? String(test.lipidProfile.triglycerides) : "",
        esr: test.otherTests?.ESR !== undefined ? String(test.otherTests.ESR) : "",
        crp: test.otherTests?.CRP !== undefined ? String(test.otherTests.CRP) : "",
        glucoseRandom: test.otherTests?.RBS !== undefined ? String(test.otherTests.RBS) : "",
        hba1c: test.otherTests?.HbA1c !== undefined ? String(test.otherTests.HbA1c) : "",
    });
    const isBloodSnapshotEmpty = (snap: Record<string, string>) =>
        Object.values(snap).every((v) => String(v).trim() === "");

    const handleSubmitBlood = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!bloodPatientId) {
            toast.error("Select a patient");
            return;
        }
        const latestBloodStatus = existingBloodByPatient.get(bloodPatientId)?.status;
        if (latestBloodStatus !== "in") {
            toast.error("Tag patient IN from Labs In/Out first");
            return;
        }
        setIsSubmitting(true);
        try {
            const p = [...adultPatients, ...pediatricPatients].find(
                (x) => x._id === bloodPatientId
            );
            const savedResponse = await runWithToast(
              () =>
                editingTestId
                  ? updateLabTestApi(editingTestId, {
                      patientId: bloodPatientId,
                      patientName: p?.patientName || "Patient",
                      patientCode: p?.patientCode,
                      status: "completed",
                      CBC: {
                        WBCs: num(wbcs),
                        RBCs: num(rbcs),
                        hemoglobin: num(hemoglobin),
                        hematocrit: num(hematocrit),
                        platelets: num(platelets),
                        neutrophils: num(granulocytesHash),
                        lymphocytes: num(lymphocytesPercentage),
                        eosinophils: num(midRangePercentage),
                        monocytes: num(granulocytesPercentage),
                      },
                      LFT: {
                        ALT: num(altGpt),
                        AST: num(astGot),
                        ALP: num(alkalinePhosphatase),
                        albumin: num(albumin),
                        totalBilirubin: num(totalBilirubin),
                        directBilirubin: num(directBilirubin),
                      },
                      RFT: {
                        creatinine: num(creatinine),
                        urea: num(urea),
                      },
                      lipidProfile: {
                        totalCholesterol: num(cholesterol),
                        HDL: num(hdl),
                        LDL: num(ldl),
                        triglycerides: num(tg),
                      },
                      otherTests: {
                        ESR: num(esr),
                        CRP: num(crp),
                        RBS: num(glucoseRandom),
                        HbA1c: num(hba1c),
                      },
                    })
                  : createLabTestApi({
                      patientId: bloodPatientId,
                      patientName: p?.patientName || "Patient",
                      patientCode: p?.patientCode,
                      testType: "blood",
                      status: "completed",
                      CBC: {
                        WBCs: num(wbcs),
                        RBCs: num(rbcs),
                        hemoglobin: num(hemoglobin),
                        hematocrit: num(hematocrit),
                        platelets: num(platelets),
                        neutrophils: num(granulocytesHash),
                        lymphocytes: num(lymphocytesPercentage),
                        eosinophils: num(midRangePercentage),
                        monocytes: num(granulocytesPercentage),
                      },
                      LFT: {
                        ALT: num(altGpt),
                        AST: num(astGot),
                        ALP: num(alkalinePhosphatase),
                        albumin: num(albumin),
                        totalBilirubin: num(totalBilirubin),
                        directBilirubin: num(directBilirubin),
                      },
                      RFT: {
                        creatinine: num(creatinine),
                        urea: num(urea),
                      },
                      lipidProfile: {
                        totalCholesterol: num(cholesterol),
                        HDL: num(hdl),
                        LDL: num(ldl),
                        triglycerides: num(tg),
                      },
                      otherTests: {
                        ESR: num(esr),
                        CRP: num(crp),
                        RBS: num(glucoseRandom),
                        HbA1c: num(hba1c),
                      },
                    }),
              {
                loading: editingTestId ? "Updating blood lab..." : "Saving blood lab...",
                success: editingTestId ? "Blood lab record updated" : "Blood lab record saved",
                error: editingTestId ? "Failed to update blood lab" : "Failed to save blood lab",
              },
            );
            const savedTestId = editingTestId || savedResponse.data?._id;
            if (savedTestId) {
                await updateLabTestApi(savedTestId, {
                    status: "out",
                    outTimestamp: new Date().toISOString(),
                });
            }
            void queryClient.invalidateQueries({ queryKey: ["labs", "recent"] });
            void queryClient.invalidateQueries({ queryKey: queryKeys.labs.statistics });
        } catch {
            return;
        } finally {
            setIsSubmitting(false);
        }
        markBloodSubmitted();
        setIsBloodDialogOpen(false);
        setEditingTestId(null);
        setBloodPatientId("");
        // Reset all states
        setWbcs(""); setLymphocytesHash(""); setMidRangeHash(""); setGranulocytesHash("");
        setLymphocytesPercentage(""); setMidRangePercentage(""); setGranulocytesPercentage("");
        setRbcs(""); setHemoglobin(""); setHematocrit(""); setMcv(""); setMch(""); setMchc(""); setRdwCv(""); setRdwSd("");
        setPlatelets(""); setMpv(""); setPdw(""); setPct(""); setPLcc(""); setPLcr(""); setEsr("");
        setAltGpt(""); setAstGot(""); setAlkalinePhosphatase(""); setAlbumin(""); setTotalBilirubin(""); setDirectBilirubin("");
        setPtInr(""); setPtTime(""); setPtPercentage(""); setPtt("");
        setCreatinine(""); setUrea(""); setUricAcid("");
        setCholesterol(""); setTg(""); setHdl(""); setLdl("");
        setKPlus(""); setCaPlusPlus(""); setNaPlus("");
        setGlucoseRandom(""); setGlucoseFasting(""); setGlucosePostPrandial(""); setHba1c("");
        setHbv(""); setHcv(""); setAlfaFetoprotein(""); setPsa(""); setBHcg(""); setAntiD(""); setRheumatoidFactor(""); setAsot(""); setCrp("");
    };

    const handleRowClick = (row: { testId?: string; raw?: LabTest }) => {
        if (!canEdit || !row.testId || !row.raw) return;
        const test = row.raw;
        setEditingTestId(row.testId);
        setIsBloodDialogOpen(true);
        setBloodPatientId(test.patientId ?? "");
        setWbcs(test.CBC?.WBCs !== undefined ? String(test.CBC.WBCs) : "");
        setRbcs(test.CBC?.RBCs !== undefined ? String(test.CBC.RBCs) : "");
        setHemoglobin(test.CBC?.hemoglobin !== undefined ? String(test.CBC.hemoglobin) : "");
        setHematocrit(test.CBC?.hematocrit !== undefined ? String(test.CBC.hematocrit) : "");
        setPlatelets(test.CBC?.platelets !== undefined ? String(test.CBC.platelets) : "");
        setGranulocytesHash(test.CBC?.neutrophils !== undefined ? String(test.CBC.neutrophils) : "");
        setLymphocytesPercentage(test.CBC?.lymphocytes !== undefined ? String(test.CBC.lymphocytes) : "");
        setMidRangePercentage(test.CBC?.eosinophils !== undefined ? String(test.CBC.eosinophils) : "");
        setGranulocytesPercentage(test.CBC?.monocytes !== undefined ? String(test.CBC.monocytes) : "");
        setAltGpt(test.LFT?.ALT !== undefined ? String(test.LFT.ALT) : "");
        setAstGot(test.LFT?.AST !== undefined ? String(test.LFT.AST) : "");
        setAlkalinePhosphatase(test.LFT?.ALP !== undefined ? String(test.LFT.ALP) : "");
        setAlbumin(test.LFT?.albumin !== undefined ? String(test.LFT.albumin) : "");
        setTotalBilirubin(test.LFT?.totalBilirubin !== undefined ? String(test.LFT.totalBilirubin) : "");
        setDirectBilirubin(test.LFT?.directBilirubin !== undefined ? String(test.LFT.directBilirubin) : "");
        setCreatinine(test.RFT?.creatinine !== undefined ? String(test.RFT.creatinine) : "");
        setUrea(test.RFT?.urea !== undefined ? String(test.RFT.urea) : "");
        setCholesterol(test.lipidProfile?.totalCholesterol !== undefined ? String(test.lipidProfile.totalCholesterol) : "");
        setHdl(test.lipidProfile?.HDL !== undefined ? String(test.lipidProfile.HDL) : "");
        setLdl(test.lipidProfile?.LDL !== undefined ? String(test.lipidProfile.LDL) : "");
        setTg(test.lipidProfile?.triglycerides !== undefined ? String(test.lipidProfile.triglycerides) : "");
        setEsr(test.otherTests?.ESR !== undefined ? String(test.otherTests.ESR) : "");
        setCrp(test.otherTests?.CRP !== undefined ? String(test.otherTests.CRP) : "");
        setGlucoseRandom(test.otherTests?.RBS !== undefined ? String(test.otherTests.RBS) : "");
        setHba1c(test.otherTests?.HbA1c !== undefined ? String(test.otherTests.HbA1c) : "");
    };

    const renderLabStatusBadge = (value: string) => {
        if (value === "required") {
            return (
                <Badge variant="orange">
                    Required
                </Badge>
            );
        }
        if (value === "in" || value === "pending") {
            return <Badge variant="default" className="bg-green-500 hover:bg-green-500">In</Badge>;
        }
        if (value === "out" || value === "completed") {
            return <Badge variant="default" className="bg-red-500 hover:bg-red-500">Out</Badge>;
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
                    <span className="font-mono text-xs font-medium whitespace-nowrap">{value}</span>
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
                key: 'blood',
                header: 'Blood',
                width: 'w-16 text-center',
                render: (value: string) => renderLabStatusBadge(value)
            },
            {
                key: 'time',
                header: 'Created At',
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
                    <div className="flex items-center gap-2">
                    {canEdit ? (
                    <Drawer direction="bottom" open={isBloodDialogOpen} onOpenChange={setIsBloodDialogOpen}>
                    <DrawerTrigger asChild>
                        <Button className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200">
                          Add Patient to Blood Lab
                        </Button>
                    </DrawerTrigger>
                    <DrawerContent fullscreen className="p-0 gap-0">
                        <div className="w-full h-full bg-white dark:bg-slate-900 overflow-y-auto">
                        <DrawerHeader className="px-4 md:px-6">
                            <div className="w-full flex justify-end">
                                <Button variant="ghost" size="icon" onClick={() => setIsBloodDialogOpen(false)}>
                                    <X className="w-5 h-5" />
                                </Button>
                            </div>
                            <DrawerTitle>{editingTestId ? "Edit Blood Lab" : "Add Patient to Blood Lab"}</DrawerTitle>
                            <DrawerDescription>
                                Enter patient details and assign their blood lab status.
                            </DrawerDescription>
                        </DrawerHeader>
                        <form onSubmit={handleSubmitBlood} className="w-full px-4 md:px-6 pb-6">
                            <div className="flex flex-col gap-4 py-4 w-full [&>div]:border-b [&>div]:border-slate-100 [&>div]:pb-3 dark:[&>div]:border-slate-800">
                                <div className="flex items-center gap-4">
                                    <Label htmlFor="blood-lab-patient" className="text-left w-40">
                                        Patient{" "}
                                        <span className="text-destructive" aria-hidden>
                                            *
                                        </span>
                                    </Label>
                                    <PatientSelectCombobox
                                        id="blood-lab-patient"
                                        required
                                        value={bloodPatientId}
                                        onValueChange={(id) => {
                                            setBloodPatientId(id);
                                            const existing = existingBloodByPatient.get(id);
                                            if (existing) {
                                                const current = getBloodSnapshotFromForm();
                                                const existingSnapshot = getBloodSnapshotFromTest(existing);
                                                const hasUserInput = !isBloodSnapshotEmpty(current);
                                                const sameAsExisting =
                                                    JSON.stringify(current) === JSON.stringify(existingSnapshot);
                                                if (hasUserInput && !sameAsExisting) {
                                                    const shouldFill = window.confirm(
                                                        "Would you like to fill in the existing patient data or leave as is?",
                                                    );
                                                    if (!shouldFill) {
                                                        setEditingTestId(null);
                                                        return;
                                                    }
                                                }
                                                handleRowClick({ testId: existing._id, raw: existing });
                                            } else {
                                                setEditingTestId(null);
                                            }
                                        }}
                                        options={patientOptions}
                                        placeholder="Select patient"
                                        triggerClassName="flex-1"
                                    />
                                </div>

                                
                                <div className="h-px bg-slate-200 my-6" />

                                <h3 className="text-lg font-semibold text-slate-800 mb-4">Complete Blood Count (CBC)</h3>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">WBCs</Label>



                                    <Input value={wbcs} onChange={(e) => setWbcs(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">Lymphocytes Hash</Label>



                                    <Input value={lymphocytesHash} onChange={(e) => setLymphocytesHash(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">Mid-range Hash</Label>



                                    <Input value={midRangeHash} onChange={(e) => setMidRangeHash(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">Granulocytes Hash</Label>



                                    <Input value={granulocytesHash} onChange={(e) => setGranulocytesHash(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">Lymphocytes Percentage</Label>



                                    <Input value={lymphocytesPercentage} onChange={(e) => setLymphocytesPercentage(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">Mid-range Percentage</Label>



                                    <Input value={midRangePercentage} onChange={(e) => setMidRangePercentage(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">Granulocytes Percentage</Label>



                                    <Input value={granulocytesPercentage} onChange={(e) => setGranulocytesPercentage(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">RBCs</Label>



                                    <Input value={rbcs} onChange={(e) => setRbcs(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">Hemoglobin</Label>



                                    <Input value={hemoglobin} onChange={(e) => setHemoglobin(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">Hematocrit</Label>



                                    <Input value={hematocrit} onChange={(e) => setHematocrit(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">MCV</Label>



                                    <Input value={mcv} onChange={(e) => setMcv(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">MCH</Label>



                                    <Input value={mch} onChange={(e) => setMch(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">MCHC</Label>



                                    <Input value={mchc} onChange={(e) => setMchc(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">RDW-CV</Label>



                                    <Input value={rdwCv} onChange={(e) => setRdwCv(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">RDW-SD</Label>



                                    <Input value={rdwSd} onChange={(e) => setRdwSd(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">Platelets</Label>



                                    <Input value={platelets} onChange={(e) => setPlatelets(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">MPV</Label>



                                    <Input value={mpv} onChange={(e) => setMpv(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">PDW</Label>



                                    <Input value={pdw} onChange={(e) => setPdw(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">PCT</Label>



                                    <Input value={pct} onChange={(e) => setPct(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">P-LCC</Label>



                                    <Input value={pLcc} onChange={(e) => setPLcc(e.target.value)} className="flex-1" />



                                </div>



                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">P-LCR</Label>



                                    <Input value={pLcr} onChange={(e) => setPLcr(e.target.value)} className="flex-1" />



                                </div>







                                <div className="flex items-center gap-4">



                                    <Label className="text-left w-40">ESR</Label>



                                    <Input value={esr} onChange={(e) => setEsr(e.target.value)} className="flex-1" />



                                </div>

                                {/* Liver Function tests */}
                                <div className="h-px bg-slate-200 my-6" />
                                <h3 className="text-lg font-semibold text-slate-800 mb-4">Liver Function Tests</h3>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">ALT(GPT)</Label>
                                    <Input value={altGpt} onChange={(e) => setAltGpt(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">AST(GOT)</Label>
                                    <Input value={astGot} onChange={(e) => setAstGot(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Alkaline phosphatase</Label>
                                    <Input value={alkalinePhosphatase} onChange={(e) => setAlkalinePhosphatase(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Albumin</Label>
                                    <Input value={albumin} onChange={(e) => setAlbumin(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Total bilirubin</Label>
                                    <Input value={totalBilirubin} onChange={(e) => setTotalBilirubin(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Direct bilirubin</Label>
                                    <Input value={directBilirubin} onChange={(e) => setDirectBilirubin(e.target.value)} className="flex-1" />
                                </div>

                                {/* Coagulation Tests */}
                                <div className="h-px bg-slate-200 my-6" />
                                <h3 className="text-lg font-semibold text-slate-800 mb-4">Coagulation Tests</h3>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">PT: INR</Label>
                                    <Input value={ptInr} onChange={(e) => setPtInr(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">PT: Time</Label>
                                    <Input value={ptTime} onChange={(e) => setPtTime(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">PT: %</Label>
                                    <Input value={ptPercentage} onChange={(e) => setPtPercentage(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">PTT</Label>
                                    <Input value={ptt} onChange={(e) => setPtt(e.target.value)} className="flex-1" />
                                </div>

                                {/* Kidney Function Tests */}
                                <div className="h-px bg-slate-200 my-6" />
                                <h3 className="text-lg font-semibold text-slate-800 mb-4">Kidney Function Tests</h3>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Creatinine</Label>
                                    <Input value={creatinine} onChange={(e) => setCreatinine(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Urea</Label>
                                    <Input value={urea} onChange={(e) => setUrea(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Uric acid</Label>
                                    <Input value={uricAcid} onChange={(e) => setUricAcid(e.target.value)} className="flex-1" />
                                </div>

                                {/* Lipid Profile */}
                                <div className="h-px bg-slate-200 my-6" />
                                <h3 className="text-lg font-semibold text-slate-800 mb-4">Lipid Profile</h3>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Cholesterol</Label>
                                    <Input value={cholesterol} onChange={(e) => setCholesterol(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">TG</Label>
                                    <Input value={tg} onChange={(e) => setTg(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">HDL</Label>
                                    <Input value={hdl} onChange={(e) => setHdl(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">LDL</Label>
                                    <Input value={ldl} onChange={(e) => setLdl(e.target.value)} className="flex-1" />
                                </div>

                                {/* Ions */}
                                <div className="h-px bg-slate-200 my-6" />
                                <h3 className="text-lg font-semibold text-slate-800 mb-4">Ions</h3>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">K+</Label>
                                    <Input value={kPlus} onChange={(e) => setKPlus(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Ca++</Label>
                                    <Input value={caPlusPlus} onChange={(e) => setCaPlusPlus(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Na+</Label>
                                    <Input value={naPlus} onChange={(e) => setNaPlus(e.target.value)} className="flex-1" />
                                </div>

                                {/* Glucose */}
                                <div className="h-px bg-slate-200 my-6" />
                                <h3 className="text-lg font-semibold text-slate-800 mb-4">Glucose</h3>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Random</Label>
                                    <Input value={glucoseRandom} onChange={(e) => setGlucoseRandom(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Fasting</Label>
                                    <Input value={glucoseFasting} onChange={(e) => setGlucoseFasting(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Post Prandial</Label>
                                    <Input value={glucosePostPrandial} onChange={(e) => setGlucosePostPrandial(e.target.value)} className="flex-1" />
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">HbA1C</Label>
                                    <Input value={hba1c} onChange={(e) => setHba1c(e.target.value)} className="flex-1" />
                                </div>

                                {/* Others */}
                                <div className="h-px bg-slate-200 my-6" />
                                <h3 className="text-lg font-semibold text-slate-800 mb-4">Others</h3>

                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">HBV</Label>
                                    <RadioGroup
                                        value={hbv}
                                        onValueChange={setHbv}
                                        className="flex-1"
                                    >
                                        <div className="flex flex-row space-x-4">
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="" id="hbv-status-default" />
                                                <Label htmlFor="hbv-status-default">Select Value</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Positive" id="hbv-status-positive" />
                                                <Label htmlFor="hbv-status-positive">Positive</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Negative" id="hbv-status-negative" />
                                                <Label htmlFor="hbv-status-negative">Negative</Label>
                                            </div>
                                        </div>
                                    </RadioGroup>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">HCV</Label>
                                    <RadioGroup
                                        value={hcv}
                                        onValueChange={setHcv}
                                        className="flex-1"
                                    >
                                        <div className="flex flex-row space-x-4">
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="" id="hcv-status-default" />
                                                <Label htmlFor="hcv-status-default">Select Value</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Positive" id="hcv-status-positive" />
                                                <Label htmlFor="hcv-status-positive">Positive</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Negative" id="hcv-status-negative" />
                                                <Label htmlFor="hcv-status-negative">Negative</Label>
                                            </div>
                                        </div>
                                    </RadioGroup>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Alfa fetoprotein</Label>
                                    <RadioGroup
                                        value={alfaFetoprotein}
                                        onValueChange={setAlfaFetoprotein}
                                        className="flex-1"
                                    >
                                        <div className="flex flex-row space-x-4">
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="" id="alfaFetoprotein-status-default" />
                                                <Label htmlFor="alfaFetoprotein-status-default">Select Value</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Positive" id="alfaFetoprotein-status-positive" />
                                                <Label htmlFor="alfaFetoprotein-status-positive">Positive</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Negative" id="alfaFetoprotein-status-negative" />
                                                <Label htmlFor="alfaFetoprotein-status-negative">Negative</Label>
                                            </div>
                                        </div>
                                    </RadioGroup>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">PSA</Label>
                                    <RadioGroup
                                        value={psa}
                                        onValueChange={setPsa}
                                        className="flex-1"
                                    >
                                        <div className="flex flex-row space-x-4">
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="" id="psa-status-default" />
                                                <Label htmlFor="psa-status-default">Select Value</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Positive" id="psa-status-positive" />
                                                <Label htmlFor="psa-status-positive">Positive</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Negative" id="psa-status-negative" />
                                                <Label htmlFor="psa-status-negative">Negative</Label>
                                            </div>
                                        </div>
                                    </RadioGroup>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">B HCG</Label>
                                    <RadioGroup
                                        value={bHcg}
                                        onValueChange={setBHcg}
                                        className="flex-1"
                                    >
                                        <div className="flex flex-row space-x-4">
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="" id="bHcg-status-default" />
                                                <Label htmlFor="bHcg-status-default">Select Value</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Positive" id="bHcg-status-positive" />
                                                <Label htmlFor="bHcg-status-positive">Positive</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Negative" id="bHcg-status-negative" />
                                                <Label htmlFor="bHcg-status-negative">Negative</Label>
                                            </div>
                                        </div>
                                    </RadioGroup>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Anti D</Label>
                                    <RadioGroup
                                        value={antiD}
                                        onValueChange={setAntiD}
                                        className="flex-1"
                                    >
                                        <div className="flex flex-row space-x-4">
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="" id="antiD-status-default" />
                                                <Label htmlFor="antiD-status-default">Select Value</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Positive" id="antiD-status-positive" />
                                                <Label htmlFor="antiD-status-positive">Positive</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="Negative" id="antiD-status-negative" />
                                                <Label htmlFor="antiD-status-negative">Negative</Label>
                                            </div>
                                        </div>
                                    </RadioGroup>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">Rheumatoid factor</Label>
                                    <Select value={rheumatoidFactor} onValueChange={setRheumatoidFactor}>
                                        <SelectTrigger className="flex-1">
                                            <SelectValue placeholder="Select status" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {absentPresentOptions.map((option) => (
                                                <SelectItem key={option} value={option}>{option}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">ASOT</Label>
                                    <Select value={asot} onValueChange={setAsot}>
                                        <SelectTrigger className="flex-1">
                                            <SelectValue placeholder="Select status" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {absentPresentOptions.map((option) => (
                                                <SelectItem key={option} value={option}>{option}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="flex items-center gap-4">
                                    <Label className="text-left w-40">CRP</Label>
                                    <Input value={crp} onChange={(e) => setCrp(e.target.value)} className="flex-1" />
                                </div>

                                <Separator className="my-4" /> {/* <--- NEW SEPARATOR */}
                            </div>
                            <DrawerFooter className="gap-2 sm:justify-end">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setIsBloodDialogOpen(false);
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
                    </div>
                </CardAction>
            </CardHeader>
            <CardContent className="p-0">
                <div className="flex justify-end pl-4 pr-0 pt-4">
                    <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden">
                        {(["in", "out", "all"] as LabsStatusFilter[]).map((option, idx) => {
                            const active = statusFilter === option;
                            return (
                                <React.Fragment key={option}>
                                    {idx > 0 && <div className="h-7 w-px bg-slate-300" />}
                                    <button
                                        type="button"
                                        className={`px-4 py-2.5 text-sm font-semibold tracking-wide transition-colors ${
                                            active ? "bg-primary text-white shadow-sm" : "text-slate-700 hover:bg-slate-100"
                                        }`}
                                        onClick={() => setStatusFilter(option)}
                                    >
                                        {option.toUpperCase()}
                                    </button>
                                </React.Fragment>
                            );
                        })}
                    </div>
                </div>
                <DataTable
                    columns={labColumns}
                    data={filteredPatients}
                    searchValue={searchTerm}
                    onSearchChange={setSearchTerm}
                    isLoading={labsTableLoading}
                    isRefreshing={labsTableRefreshing}
                    onRowClick={canEdit ? handleRowClick : undefined}
                />
            </CardContent>
        </Card>
        </div>
    );
}


