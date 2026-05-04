import React, { useState, useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import { useFormTelemetry } from "../lib/formTelemetry";
import { createLabTestApi, deleteLabTestApi, updateLabTestApi } from "../lib/labsApi";
import {
  queryKeys,
  type LabsStatusFilter,
  prefetchRecentLabTestsPagesAhead,
  useAdultPatientsQuery,
  usePatientLabTestsQuery,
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
import { Label } from "@ui/label";
import { PatientSelectCombobox } from "@ui/patient-select-combobox";
import { InOutSelector } from "@ui/in-out-selector";
import type { DualLabStatus, TripleLabStatus } from "@ui/in-out-selector";

import { UrineLabsModule } from "./UrineLabsModule";
import { StoolLabsModule } from "./StoolLabsModule";
import { BloodLabsModule } from "./BloodLabsModule";
import { AddCrUreaPatientDialog } from "./AddCrUreaPatientDialog";
import { resolvePatientCode } from "../utils/patientDisplay";
import { formatLocalDateTime } from "../utils/dateTime";
interface LabsModuleProps {
    activeLabSection?: string; // e.g., "labs", "labs-blood", "labs-urine"
}

type LabsOverviewStatus = DualLabStatus;
type SpecificLabStatus = TripleLabStatus;

export function LabsModule({ activeLabSection }: LabsModuleProps) {
    const canEdit = useCanEdit();
    const queryClient = useQueryClient();
    const [labsPage, setLabsPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState<LabsStatusFilter>("in");
    const LABS_PAGE_SIZE = 10;
    const isCrUreaSection = activeLabSection === "labs-cr_urea";
    const isInOutOverviewSection = !activeLabSection || activeLabSection === "labs-overall-status";
    const effectiveStatusFilter: LabsStatusFilter = isInOutOverviewSection ? "all" : statusFilter;

    const recentLabsQuery = useRecentLabTestsQuery({
      page: labsPage,
      limit: LABS_PAGE_SIZE,
      search: searchTerm,
      testType: isCrUreaSection ? "cr_urea" : "",
      includeFinished: isCrUreaSection ? false : true,
      statusFilter: effectiveStatusFilter,
    });
    const recentTests = recentLabsQuery.data?.data ?? [];
    const recentTestsPagination = recentLabsQuery.data?.pagination;
    const labsTableLoading = recentLabsQuery.isLoading;
    const labsTableRefreshing =
      recentLabsQuery.isFetching && !recentLabsQuery.isLoading && Boolean(recentLabsQuery.data);

    useEffect(() => {
        setLabsPage(1);
    }, [searchTerm, effectiveStatusFilter]);

    useEffect(() => {
        const totalPages = recentTestsPagination?.pages ?? 0;
        if (totalPages <= 0) return;
        prefetchRecentLabTestsPagesAhead(queryClient, {
            currentPage: labsPage,
            totalPages,
            limit: LABS_PAGE_SIZE,
            search: searchTerm,
            testType: isCrUreaSection ? "cr_urea" : "",
            includeFinished: isCrUreaSection ? false : true,
            statusFilter: effectiveStatusFilter,
        });
    }, [labsPage, LABS_PAGE_SIZE, queryClient, recentTestsPagination?.pages, searchTerm, isCrUreaSection, effectiveStatusFilter]);

    // Hooks must run unconditionally — do not place early returns above local state/memo.
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isCrUreaDialogOpen, setIsCrUreaDialogOpen] = useState(false);
    const { markSubmitted: markLabStatusSubmitted } = useFormTelemetry(
      "add-patient-to-lab-status",
      "Add Patient to Lab Status",
      isDialogOpen,
    );
    const [patientId, setPatientId] = useState("");
    const [labsStatus, setLabsStatus] = useState<LabsOverviewStatus>(null);
    const [bloodStatus, setBloodStatus] = useState<SpecificLabStatus>(null);
    const [urineStatus, setUrineStatus] = useState<SpecificLabStatus>(null);
    const [stoolStatus, setStoolStatus] = useState<SpecificLabStatus>(null);
    const [crUreaStatus, setCrUreaStatus] = useState<SpecificLabStatus>(null);
    const [selectedCrUreaTest, setSelectedCrUreaTest] = useState<LabTest | null>(null);
    const patientHistoryQuery = usePatientLabTestsQuery(patientId || null, isDialogOpen && Boolean(patientId));

    const adultPatientsQ = useAdultPatientsQuery({
      page: 1,
      limit: 500,
      search: "",
      enabled: isDialogOpen,
    });
    const pedPatientsQ = usePediatricPatientsQuery({
      page: 1,
      limit: 500,
      search: "",
      enabled: isDialogOpen,
    });
    const adultPatients = adultPatientsQ.data?.data ?? [];
    const pediatricPatients = pedPatientsQ.data?.data ?? [];

    const patients = useMemo(() => {
        const map = new Map<
            string,
            {
                patientCode: string;
                name: string;
                time: string;
                patientId: string;
                labs?: string;
                blood?: string;
                urine?: string;
                stool?: string;
                cr_urea?: string;
                crUreaTestId?: string;
            }
        >();
        for (const t of recentTests) {
            const lt = t as LabTest;
            let row = map.get(t.patientId);
            if (!row) {
                row = {
                    patientCode: resolvePatientCode(
                        t.patientId,
                        adultPatients,
                        pediatricPatients,
                        lt.patientCode
                    ),
                    name: t.patientName,
                    time: formatLocalDateTime(lt.testDate || lt.createdAt),
                    patientId: t.patientId,
                };
                map.set(t.patientId, row);
            }
            if (t.testType === "blood") row.blood = t.status;
            if (t.testType === "urine") row.urine = t.status;
            if (t.testType === "stool") row.stool = t.status;
            if (t.testType === "labs") row.labs = t.status;
            if (t.testType === "cr_urea") {
                row.cr_urea = t.status;
                row.crUreaTestId = t._id;
            }
        }
        return Array.from(map.values());
    }, [recentTests, adultPatients, pediatricPatients]);

    const handleCrUreaRowClick = (row: { crUreaTestId?: string }) => {
        if (!canEdit || !row.crUreaTestId) return;
        const test = recentTests.find((t) => t._id === row.crUreaTestId);
        if (!test) return;
        setSelectedCrUreaTest(test);
        setIsCrUreaDialogOpen(true);
    };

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

    const latestTestByPatientAndType = useMemo(() => {
        const map = new Map<string, LabTest>();
        for (const test of recentTests) {
            const key = `${test.patientId}::${test.testType}`;
            const prev = map.get(key);
            const ts = test.testDate || test.createdAt || "";
            const prevTs = prev ? prev.testDate || prev.createdAt || "" : "";
            if (!prev || ts > prevTs) {
                map.set(key, test);
            }
        }
        return map;
    }, [recentTests]);
    const patientHistoryRows = useMemo(() => {
        const rows = patientHistoryQuery.data?.data ?? [];
        return [...rows].sort((a, b) => {
            const ta = new Date(String(a.testDate || a.createdAt)).getTime();
            const tb = new Date(String(b.testDate || b.createdAt)).getTime();
            return tb - ta;
        });
    }, [patientHistoryQuery.data]);

    // Route to specific lab modules based on activeLabSection
    if (activeLabSection === "labs-blood") {
        return <BloodLabsModule activeLabSection={activeLabSection} />;
    }
    if (activeLabSection === "labs-urine") {
        return <UrineLabsModule activeLabSection={activeLabSection} />;
    }
    if (activeLabSection === "labs-stool") {
        return <StoolLabsModule activeLabSection={activeLabSection} />;
    }

    /** Blood, urine, stool, Cr/Urea: optional triple selector (overall Labs stays In/Out only). */
    const LAB_ROWS_THREE_OPTIONS = new Set(["blood", "urine", "stool", "cr_urea"]);

    const labTypes = [
        { id: "labs", name: "Labs", status: labsStatus, setStatus: setLabsStatus },
        { id: "blood", name: "Blood", status: bloodStatus, setStatus: setBloodStatus },
        { id: "urine", name: "Urine", status: urineStatus, setStatus: setUrineStatus },
        { id: "stool", name: "Stool", status: stoolStatus, setStatus: setStoolStatus },
        { id: "cr_urea", name: "Cr/Urea", status: crUreaStatus, setStatus: setCrUreaStatus },
    ];
    const hasAnySpecificLabIn =
        bloodStatus === "in" ||
        urineStatus === "in" ||
        stoolStatus === "in" ||
        crUreaStatus === "in";
    /** Matches server: Labs cannot go OUT until every specific lab row is OUT-like. */
    const hasAnySpecificLabBlockingLabsOut =
        [bloodStatus, urineStatus, stoolStatus, crUreaStatus].some(
            (s) => s !== null && s !== "out",
        );
    const canSetSpecificLabIn = labsStatus === "in";

    const handleLabStatusChange = (
        labId: string,
        newState: LabsOverviewStatus | SpecificLabStatus,
    ) => {
        if (!patientId) return;
        if (labId === "labs") {
            const overviewState = newState as LabsOverviewStatus;
            if (overviewState === "out" && hasAnySpecificLabBlockingLabsOut) {
                toast.error(
                    "Set Blood, Urine, Stool, and Cr/Urea to OUT first, then mark Labs OUT.",
                );
                return;
            }
            setLabsStatus(overviewState);
            if (overviewState === "out") {
                if (bloodStatus !== null && bloodStatus !== "out") setBloodStatus("out");
                if (urineStatus !== null && urineStatus !== "out") setUrineStatus("out");
                if (stoolStatus !== null && stoolStatus !== "out") setStoolStatus("out");
                if (crUreaStatus !== null && crUreaStatus !== "out") setCrUreaStatus("out");
            }
            return;
        }

        const specificState = newState as SpecificLabStatus;
        if (specificState === "in" && labsStatus !== "in") {
            setLabsStatus("in");
        }
        const setterByLabId: Record<string, (v: SpecificLabStatus) => void> = {
            blood: setBloodStatus,
            urine: setUrineStatus,
            stool: setStoolStatus,
            cr_urea: setCrUreaStatus,
        };
        setterByLabId[labId]?.(specificState);
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!patientId) {
            toast.error("Select a patient");
            return;
        }
        const statusByType: Array<{
            testType: LabTest["testType"];
            status: LabsOverviewStatus | SpecificLabStatus;
        }> = [
            { testType: "labs", status: labsStatus },
            { testType: "blood", status: bloodStatus },
            { testType: "urine", status: urineStatus },
            { testType: "stool", status: stoolStatus },
            { testType: "cr_urea", status: crUreaStatus },
        ];
        /** Only persist rows that changed vs latest stored test — avoids wiping untouched labs when the form is partly empty. */
        const hasActionableChange = statusByType.some(({ testType, status }) => {
            const existing = latestTestByPatientAndType.get(`${patientId}::${testType}`);
            if (testType === "labs") {
                const stored = existing?._id ? statusToOverview(existing.status) : null;
                const desired = status as LabsOverviewStatus;
                if (desired !== null) return stored !== desired;
                return Boolean(existing?._id);
            }
            const stored = existing?._id ? statusToSpecific(existing.status) : null;
            const desired = status as SpecificLabStatus;
            if (desired !== null) return stored !== desired;
            return Boolean(existing?._id);
        });
        if (!hasActionableChange) {
            toast.error("No lab status changes to save");
            return;
        }
        const p = [...adultPatients, ...pediatricPatients].find((x) => x._id === patientId);
        if (!p) {
            toast.error("Selected patient not found");
            return;
        }
        try {
            const labsEntry = statusByType.find((x) => x.testType === "labs");
            const nonLabsEntries = statusByType.filter((x) => x.testType !== "labs");
            const orderedStatusByType =
                labsEntry?.status === "in"
                    ? [labsEntry, ...nonLabsEntries]
                    : labsEntry?.status === "out"
                        ? [...nonLabsEntries, labsEntry]
                        : [...nonLabsEntries, ...(labsEntry ? [labsEntry] : [])];
            await runWithToast(
                async () => {
                    for (const { testType, status } of orderedStatusByType) {
                        const existing = latestTestByPatientAndType.get(`${patientId}::${testType}`);
                        if (status === null) {
                            if (existing?._id) {
                                await deleteLabTestApi(existing._id);
                            }
                            continue;
                        }
                        const nowTs = new Date().toISOString();
                        const timestampPatch =
                            status === "in"
                                ? { inTimestamp: nowTs }
                                : status === "out"
                                  ? { outTimestamp: nowTs }
                                  : {};
                        if (existing?._id) {
                            await updateLabTestApi(existing._id, { status, ...timestampPatch });
                            continue;
                        }
                        await createLabTestApi({
                            patientId,
                            patientName: p.patientName,
                            patientCode: p.patientCode,
                            testType,
                            status,
                            ...timestampPatch,
                        });
                    }
                },
                {
                    loading: "Saving lab in/out statuses...",
                    success: "Lab statuses updated",
                    error: "Failed to update lab statuses",
                },
            );
            void queryClient.invalidateQueries({ queryKey: ["labs", "recent"] });
            void queryClient.invalidateQueries({ queryKey: queryKeys.labs.statistics });
        } catch {
            return;
        }
        markLabStatusSubmitted();
        setIsDialogOpen(false);
        setPatientId("");
        setLabsStatus(null);
        setBloodStatus(null);
        setUrineStatus(null);
        setStoolStatus(null);
        setCrUreaStatus(null);
    };

    const statusToOverview = (value: string | undefined): LabsOverviewStatus => {
        if (value === "in" || value === "pending") return "in";
        if (value === "out" || value === "completed") return "out";
        return null;
    };

    const statusToSpecific = (value: string | undefined): SpecificLabStatus => {
        if (value === "required") return "required";
        if (value === "in" || value === "pending") return "in";
        if (value === "out" || value === "completed") return "out";
        return null;
    };

    const handleOverviewRowClick = (row: {
        patientId?: string;
        labs?: string;
        blood?: string;
        urine?: string;
        stool?: string;
        cr_urea?: string;
    }) => {
        if (!canEdit || !row.patientId) return;
        setPatientId(row.patientId);
        setLabsStatus(statusToOverview(row.labs));
        setBloodStatus(statusToSpecific(row.blood));
        setUrineStatus(statusToSpecific(row.urine));
        setStoolStatus(statusToSpecific(row.stool));
        setCrUreaStatus(statusToSpecific(row.cr_urea));
        setIsDialogOpen(true);
    };

    const renderLabStatusBadge = (value: string | null | undefined) => {
        if (value === "required") {
            return (
                <Badge variant="orange">
                    Required
                </Badge>
            );
        }
        if (value === "in" || value === "pending") {
            return <Badge variant="default" className="bg-green-500 hover:bg-green-600 text-white shadow-sm">In</Badge>;
        }
        if (value === "out" || value === "completed") {
            return <Badge variant="destructive" className="shadow-sm">Out</Badge>;
        }
        return null;
    };

    const getLabSectionTitle = (section?: string) => {
        switch (section) {
            case "labs-cr_urea": return "Cr/Urea Lab Queue";
            default: return "Lab Activity Overview";
        }
    };

    const getDynamicLabColumns = (section?: string) => {
        const baseColumns = [
            {
                key: "patientCode",
                header: "Patient code",
                width: "w-40",
                render: (v: string) => <span className="font-mono text-xs whitespace-nowrap">{v}</span>,
            },
            { key: "name", header: "Name" },
        ];

        const statusRender = (v: string | null | undefined) => renderLabStatusBadge(v);

        if (!section || section === "labs-overall-status") {
            return [
                ...baseColumns,
                { key: "labs", header: "Labs", render: statusRender },
                { key: "blood", header: "Blood", render: statusRender },
                { key: "urine", header: "Urine", render: statusRender },
                { key: "stool", header: "Stool", render: statusRender },
                { key: "cr_urea", header: "Cr/Urea", render: statusRender },
                {
                    key: "time",
                    header: "Created At",
                    width: "w-48",
                    render: (v: string) => <span className="text-xs text-slate-600 whitespace-nowrap">{v}</span>,
                },
            ];
        } else if (section === "labs-cr_urea") {
            return [
                ...baseColumns,
                { key: "cr_urea", header: "Status", render: statusRender },
                {
                    key: "time",
                    header: "Created At",
                    width: "w-48",
                    render: (v: string) => <span className="text-xs text-slate-600 whitespace-nowrap">{v}</span>,
                },
            ];
        }
        
        return baseColumns;
    };

    const filteredPatients = patients;

    const labColumns = getDynamicLabColumns(activeLabSection);

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
                <CardHeader className="bg-white border-b border-slate-100 [.border-b]:pb-6 py-5">
                    <div>
                        <CardTitle className="text-xl font-bold text-slate-900">{getLabSectionTitle(activeLabSection)}</CardTitle>
                        <p className="text-sm text-slate-500 mt-1">Manage lab requests and results status</p>
                    </div>
                    <CardAction className="self-center">
                        <div className="flex items-center gap-2">
                        {canEdit && activeLabSection === "labs-cr_urea" && (
                            <div className="flex gap-2">
                                <Button
                                    className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200"
                                    onClick={() => {
                                        setSelectedCrUreaTest(null);
                                        setIsCrUreaDialogOpen(true);
                                    }}
                                >
                                    <Plus className="mr-2 h-4 w-4" /> Add Patient to Cr/Urea
                                </Button>
                            </div>
                        )}
                        {canEdit && (!activeLabSection || activeLabSection === "labs-overall-status") && (
                            <Drawer
                                direction="bottom"
                                open={isDialogOpen}
                                onOpenChange={(open) => {
                                    setIsDialogOpen(open);
                                    if (!open) {
                                        setPatientId("");
                                        setLabsStatus(null);
                                        setBloodStatus(null);
                                        setUrineStatus(null);
                                        setStoolStatus(null);
                                        setCrUreaStatus(null);
                                    }
                                }}
                            >
                                <DrawerTrigger asChild>
                                    <Button className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200">
                                        <Plus className="mr-2 h-4 w-4" /> Add Patient to Lab
                                    </Button>
                                </DrawerTrigger>
                                <DrawerContent fullscreen className="p-0 gap-0">
                                    <div className="bg-white dark:bg-slate-900 w-full h-full overflow-hidden flex flex-col">
                                        <DrawerHeader className="px-8 py-6 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                                            <div className="w-full flex justify-end">
                                                <Button variant="ghost" size="icon" onClick={() => setIsDialogOpen(false)}>
                                                    <X className="w-5 h-5" />
                                                </Button>
                                            </div>
                                            <DrawerTitle className="text-2xl font-bold text-center text-slate-900 dark:text-slate-100">Add Patient to Lab Status</DrawerTitle>
                                            <DrawerDescription className="text-center text-slate-500 dark:text-slate-400">
                                                Select a patient and update their lab in/out statuses.
                                            </DrawerDescription>
                                        </DrawerHeader>
                                        
                                        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
                                            <div className="flex flex-col gap-8 p-8 overflow-y-auto flex-1">
                                                <div className="flex items-center gap-4">
                                                    <Label
                                                        htmlFor="lab-overview-patient"
                                                        className="text-left w-40 shrink-0 font-semibold text-slate-900 dark:text-slate-100"
                                                    >
                                                        Patient{" "}
                                                        <span className="text-destructive" aria-hidden>
                                                            *
                                                        </span>
                                                    </Label>
                                                    <PatientSelectCombobox
                                                        id="lab-overview-patient"
                                                        required
                                                        value={patientId}
                                                        onValueChange={setPatientId}
                                                        options={patientOptions}
                                                        placeholder="Select patient"
                                                        triggerClassName="flex-1 h-8 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-xl"
                                                    />
                                                </div>

                                                <div className="space-y-4">
                                                    <div className="space-y-1">
                                                        <Label className="text-base font-semibold text-slate-900 dark:text-slate-100">
                                                            Lab status
                                                        </Label>
                                                        <p className="text-sm text-slate-500 dark:text-slate-400">
                                                            Set only the labs that apply — Blood, Urine, Stool, and Cr/Urea use{" "}
                                                            <span className="font-medium text-slate-700 dark:text-slate-200">Required</span>,{" "}
                                                            <span className="font-medium text-slate-700 dark:text-slate-200">In</span>, then{" "}
                                                            <span className="font-medium text-slate-700 dark:text-slate-200">Out</span>. Overall{" "}
                                                            <strong>Labs</strong> is optional (In / Out only).
                                                        </p>
                                                    </div>
                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                        {labTypes.map((lab) => {
                                                            const rowTripleOptions = LAB_ROWS_THREE_OPTIONS.has(lab.id);
                                                            const rowLabelId = `lab-status-row-${lab.id}`;
                                                            return (
                                                            <div key={lab.id} className="p-4 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-between gap-3 flex-wrap">
                                                                <span id={rowLabelId} className="font-medium text-slate-700 dark:text-slate-200">
                                                                    {lab.name}
                                                                </span>
                                                                <div className="flex items-center gap-2 sm:gap-3 shrink-0 justify-end">
                                                                    {rowTripleOptions ? (
                                                                        <InOutSelector
                                                                            variant="triple"
                                                                            key={`${patientId}-${lab.id}-${lab.status ?? "none"}`}
                                                                            initialState={lab.status as TripleLabStatus}
                                                                            ariaLabelledBy={rowLabelId}
                                                                            disableRequired={!patientId}
                                                                            disableIn={!patientId || !canSetSpecificLabIn}
                                                                            disableOut={!patientId}
                                                                            onChange={(newState) =>
                                                                                handleLabStatusChange(lab.id, newState)
                                                                            }
                                                                        />
                                                                    ) : (
                                                                        <InOutSelector
                                                                            key={`${patientId}-${lab.id}-${lab.status ?? "none"}`}
                                                                            initialState={lab.status as LabsOverviewStatus}
                                                                            ariaLabelledBy={rowLabelId}
                                                                            disableIn={!patientId}
                                                                            disableOut={
                                                                                !patientId ||
                                                                                (lab.id === "labs" &&
                                                                                    hasAnySpecificLabBlockingLabsOut)
                                                                            }
                                                                            onChange={(newState) =>
                                                                                handleLabStatusChange(lab.id, newState)
                                                                            }
                                                                        />
                                                                    )}
                                                                </div>
                                                            </div>
                                                            );
                                                        })}
                                                    </div>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                                        Flow: mark <strong>Labs</strong> IN before setting a specific lab to IN; mark{" "}
                                                        <strong>Labs</strong> OUT only after every specific lab that is not OUT has been cleared or set OUT.
                                                    </p>
                                                </div>
                                                <div className="space-y-3">
                                                    <Label className="text-base font-semibold text-slate-900 dark:text-slate-100">
                                                        In/Out History
                                                    </Label>
                                                    {!patientId ? (
                                                        <p className="text-sm text-slate-500">Select a patient to view status history.</p>
                                                    ) : patientHistoryQuery.isLoading ? (
                                                        <p className="text-sm text-slate-500">Loading history...</p>
                                                    ) : patientHistoryRows.length === 0 ? (
                                                        <p className="text-sm text-slate-500">No lab in/out history for this patient.</p>
                                                    ) : (
                                                        <div className="rounded-xl border border-slate-200 overflow-hidden">
                                                            <table className="w-full text-sm">
                                                                <thead className="bg-slate-50">
                                                                    <tr>
                                                                        <th className="text-left p-3 font-medium text-slate-700">Lab</th>
                                                                        <th className="text-left p-3 font-medium text-slate-700">Status</th>
                                                                        <th className="text-left p-3 font-medium text-slate-700">In At</th>
                                                                        <th className="text-left p-3 font-medium text-slate-700">Out At</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody>
                                                                    {patientHistoryRows.map((row) => (
                                                                        <tr key={row._id} className="border-t border-slate-100">
                                                                            <td className="p-3 capitalize">{row.testType.replace("_", "/")}</td>
                                                                            <td className="p-3">{renderLabStatusBadge(row.status) ?? <span>-</span>}</td>
                                                                            <td className="p-3 text-xs text-slate-600">
                                                                                {row.inTimestamp ? formatLocalDateTime(row.inTimestamp) : "-"}
                                                                            </td>
                                                                            <td className="p-3 text-xs text-slate-600">
                                                                                {row.outTimestamp ? formatLocalDateTime(row.outTimestamp) : "-"}
                                                                            </td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <DrawerFooter className="px-8 py-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex-shrink-0">
                                                <div className="flex gap-3 w-full">
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        className="flex-1 h-12 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                                                        onClick={() => setIsDialogOpen(false)}
                                                    >
                                                        Cancel
                                                    </Button>
                                                    <Button
                                                        type="submit"
                                                        className="flex-1 h-12 bg-primary hover:bg-primary/90 text-white font-semibold shadow-md shadow-green-200"
                                                    >
                                                        Submit Lab Status
                                                    </Button>
                                                </div>
                                            </DrawerFooter>
                                        </form>
                                    </div>
                                </DrawerContent>
                            </Drawer>
                        )}
                        </div>
                    </CardAction>
                </CardHeader>
                <CardContent className="p-0">
                    {!isInOutOverviewSection && (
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
                    )}
                    <DataTable
                        columns={labColumns}
                        data={filteredPatients}
                        searchable
                        manualPagination
                        pageSize={LABS_PAGE_SIZE}
                        currentPage={labsPage}
                        totalPages={recentTestsPagination?.pages ?? 1}
                        totalItems={recentTestsPagination?.total ?? filteredPatients.length}
                        onPageChange={(page) => setLabsPage(page)}
                        searchValue={searchTerm}
                        onSearchChange={setSearchTerm}
                        isLoading={labsTableLoading}
                        isRefreshing={labsTableRefreshing}
                        onRowClick={
                            canEdit && activeLabSection === "labs-cr_urea"
                                ? handleCrUreaRowClick
                                : canEdit && (!activeLabSection || activeLabSection === "labs-overall-status")
                                    ? handleOverviewRowClick
                                    : undefined
                        }
                    />
                </CardContent>
            </Card>
            <AddCrUreaPatientDialog
                isOpen={isCrUreaDialogOpen}
                onClose={() => {
                    setIsCrUreaDialogOpen(false);
                    setSelectedCrUreaTest(null);
                }}
                initialTest={selectedCrUreaTest}
                readOnly={!canEdit}
            />
        </div>
    );
}


