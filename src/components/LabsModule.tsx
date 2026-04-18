import React, { useState, useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { useCanEdit } from "../hooks/useCanEdit";
import {
  prefetchRecentLabTestsPagesAhead,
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
import { Label } from "@ui/label";
import { PatientSelectCombobox } from "@ui/patient-select-combobox";
import { InOutSelector } from "@ui/in-out-selector";

import { UrineLabsModule } from "./UrineLabsModule";
import { StoolLabsModule } from "./StoolLabsModule";
import { BloodLabsModule } from "./BloodLabsModule";
import { AddCrUreaPatientDialog } from "./AddCrUreaPatientDialog";
import { resolvePatientCode } from "../utils/patientDisplay";
import { formatLocalDateTime } from "../utils/dateTime";
interface LabsModuleProps {
    activeLabSection?: string; // e.g., "labs", "labs-blood", "labs-urine"
}

type LabStatusType = "in" | "out" | null;

export function LabsModule({ activeLabSection }: LabsModuleProps) {
    const canEdit = useCanEdit();
    const queryClient = useQueryClient();
    const [labsPage, setLabsPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState("");
    const LABS_PAGE_SIZE = 10;

    const recentLabsQuery = useRecentLabTestsQuery({
      page: labsPage,
      limit: LABS_PAGE_SIZE,
      search: searchTerm,
    });
    const recentTests = recentLabsQuery.data?.data ?? [];
    const recentTestsPagination = recentLabsQuery.data?.pagination;
    const labsTableLoading = recentLabsQuery.isLoading;
    const labsTableRefreshing =
      recentLabsQuery.isFetching && !recentLabsQuery.isLoading && Boolean(recentLabsQuery.data);

    useEffect(() => {
        setLabsPage(1);
    }, [searchTerm]);

    useEffect(() => {
        const totalPages = recentTestsPagination?.pages ?? 0;
        if (totalPages <= 0) return;
        prefetchRecentLabTestsPagesAhead(queryClient, {
            currentPage: labsPage,
            totalPages,
            limit: LABS_PAGE_SIZE,
            search: searchTerm,
        });
    }, [labsPage, LABS_PAGE_SIZE, queryClient, recentTestsPagination?.pages, searchTerm]);

    // Hooks must run unconditionally — do not place early returns above local state/memo.
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isCrUreaDialogOpen, setIsCrUreaDialogOpen] = useState(false);
    const [patientId, setPatientId] = useState("");
    const [overallLabStatus, setOverallLabStatus] = useState<LabStatusType>(null);
    const [bloodStatus, setBloodStatus] = useState<LabStatusType>(null);
    const [urineStatus, setUrineStatus] = useState<LabStatusType>(null);
    const [stoolStatus, setStoolStatus] = useState<LabStatusType>(null);
    const [crUreaStatus, setCrUreaStatus] = useState<LabStatusType>(null);
    const [selectedCrUreaTest, setSelectedCrUreaTest] = useState<LabTest | null>(null);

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

    const labTypes = [
        { id: "overall_lab", name: "Labs", status: overallLabStatus, setStatus: setOverallLabStatus },
        { id: "blood", name: "Blood", status: bloodStatus, setStatus: setBloodStatus },
        { id: "urine", name: "Urine", status: urineStatus, setStatus: setUrineStatus },
        { id: "stool", name: "Stool", status: stoolStatus, setStatus: setStoolStatus },
        { id: "cr_urea", name: "Cr/Urea", status: crUreaStatus, setStatus: setCrUreaStatus },
    ];

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!patientId) {
            toast.error("Select a patient");
            return;
        }
        const p = [...adultPatients, ...pediatricPatients].find((x) => x._id === patientId);
        console.log("Adding patient to lab:", {
            patientId,
            patientName: p?.patientName,
            blood: bloodStatus,
            urine: urineStatus,
            stool: stoolStatus,
            cr_urea: crUreaStatus,
        });
        setIsDialogOpen(false);
        setPatientId("");
        setBloodStatus(null);
        setUrineStatus(null);
        setStoolStatus(null);
        setCrUreaStatus(null);
    };

    const renderLabStatusBadge = (value: string | null | undefined) => {
        if (value === "in" || value === "pending") {
            return <Badge variant="destructive" className="shadow-sm">In</Badge>;
        }
        if (value === "out" || value === "completed") {
            return <Badge variant="default" className="bg-green-500 hover:bg-green-600 text-white shadow-sm">Out</Badge>;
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
                            <Drawer direction="bottom" open={isDialogOpen} onOpenChange={setIsDialogOpen}>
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
                                                    <Label className="text-left w-40 shrink-0 font-semibold text-slate-900 dark:text-slate-100">
                                                        Patient
                                                    </Label>
                                                    <PatientSelectCombobox
                                                        value={patientId}
                                                        onValueChange={setPatientId}
                                                        options={patientOptions}
                                                        placeholder="Select patient"
                                                        triggerClassName="flex-1 h-12 bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 rounded-xl"
                                                    />
                                                </div>

                                                <div className="space-y-4">
                                                    <Label className="text-base font-semibold text-slate-900 dark:text-slate-100">Lab Status Updates</Label>
                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                        {labTypes.map((lab) => (
                                                            <div key={lab.id} className="p-4 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-between">
                                                                <span className="font-medium text-slate-700 dark:text-slate-200">{lab.name}</span>
                                                                <InOutSelector
                                                                    initialState={lab.status}
                                                                    onChange={(newState) => lab.setStatus(newState)}
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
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
                    </CardAction>
                </CardHeader>
                <CardContent className="p-0">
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


