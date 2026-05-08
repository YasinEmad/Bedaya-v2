import React, { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Badge } from "@ui/badge";
import { DataTable } from "@ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ui/dialog";
import {
  AddPatientToClinicForm,
  type ClinicQueueSubmitPayload,
} from "./AddPatientToClinicForm";
import { ClinicCatalogEditor } from "./ClinicCatalogEditor";
import {
  Heart,
  Bone,
  Eye,
  Baby,
  Stethoscope,
  Scissors,
  Ear,
  Users,
  Plus,
  Clock,
  Trash2,
  ChevronDown,
  ChevronRight,
  Settings2,
  Pencil,
} from "lucide-react";
import { Button } from "@ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui/select";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import { useFormTelemetry } from "../lib/formTelemetry";
import type { AuthUser, ClinicVisit } from "../lib/types/domain";
import { createClinicVisitApi, deleteClinicVisitApi, updateClinicVisitApi } from "../lib/clinicsApi";
import {
  prefetchClinicVisitsPagesAhead,
  queryKeys,
  useAdultPatientsQuery,
  useClinicStatisticsQuery,
  useClinicVisitsByTypeQuery,
  usePediatricPatientsQuery,
} from "../lib/queries";
import { resolvePatientCode } from "../utils/patientDisplay";
import { formatLocalDateTime } from "../utils/dateTime";
import { apiFetch, apiFetchJson } from "../lib/api";

interface ClinicsModuleProps {
  activeClinic: string;
}

type ClinicVisitFormSeed = {
  patientId: string;
  patientName: string;
  selectedDiagnoses: string[];
  selectedTreatments: string[];
};

const CLINIC_META: Array<{
  id: ClinicVisit["clinicType"];
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}> = [
  {
    id: "internal-medicine",
    name: "Internal Medicine",
    icon: Stethoscope,
    color: "bg-blue-100 text-blue-600",
  },
  {
    id: "orthopedics",
    name: "Orthopedics",
    icon: Bone,
    color: "bg-green-100 text-green-600",
  },
  {
    id: "ophthalmology",
    name: "Ophthalmology",
    icon: Eye,
    color: "bg-purple-100 text-purple-600",
  },
  {
    id: "obstetrics-gynecology",
    name: "Obs & Gynecology",
    icon: Baby,
    color: "bg-pink-100 text-pink-600",
  },
  {
    id: "dermatology",
    name: "Dermatology",
    icon: Users,
    color: "bg-yellow-100 text-yellow-600",
  },
  { id: "dental", name: "Dental", icon: Users, color: "bg-cyan-100 text-cyan-600" },
  {
    id: "cardiology",
    name: "Cardiology",
    icon: Heart,
    color: "bg-red-100 text-red-600",
  },
  {
    id: "surgery",
    name: "Surgery",
    icon: Scissors,
    color: "bg-orange-100 text-orange-600",
  },
  { id: "ent", name: "ENT", icon: Ear, color: "bg-indigo-100 text-indigo-600" },
  {
    id: "pediatrics-clinic",
    name: "Pediatrics",
    icon: Baby,
    color: "bg-rose-100 text-rose-600",
  },
];

function isClinicType(id: string): id is ClinicVisit["clinicType"] {
  return CLINIC_META.some((c) => c.id === id);
}

function formatWaitSeconds(waitSeconds: number): string {
  const total = Math.max(0, Math.round(waitSeconds));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes <= 0) return `${seconds}s`;
  return `${minutes}m ${seconds}s`;
}

const CLINIC_TYPE_TO_REFERRAL_KEY: Record<ClinicVisit["clinicType"], string> = {
  "internal-medicine": "internalMedicine",
  cardiology: "cardiology",
  surgery: "surgery",
  ophthalmology: "ophthalmology",
  "obstetrics-gynecology": "obstetricGynecology",
  dermatology: "dermatology",
  orthopedics: "orthopedics",
  dental: "dental",
  ent: "ENT",
  "pediatrics-clinic": "pediatrics",
};

export function ClinicsModule({ activeClinic }: ClinicsModuleProps) {
  const queryClient = useQueryClient();
  const canEdit = useCanEdit();
  const statsQuery = useClinicStatisticsQuery();
  const statistics = statsQuery.data?.data;

  const patientsEnabled = isClinicType(activeClinic);
  const adultPatientsQ = useAdultPatientsQuery({
    page: 1,
    limit: 500,
    search: "",
    enabled: patientsEnabled,
  });
  const pedPatientsQ = usePediatricPatientsQuery({
    page: 1,
    limit: 500,
    search: "",
    enabled: patientsEnabled,
  });
  const adultPatients = adultPatientsQ.data?.data ?? [];
  const pediatricPatients = pedPatientsQ.data?.data ?? [];

  const [isAddPatientFormOpen, setIsAddPatientFormOpen] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [clinicPage, setClinicPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [editingVisit, setEditingVisit] = useState<ClinicVisit | null>(null);
  const [formSeed, setFormSeed] = useState<ClinicVisitFormSeed | null>(null);
  const [expandedVisitIds, setExpandedVisitIds] = useState<Set<string>>(new Set());
  const [isCatalogEditorOpen, setIsCatalogEditorOpen] = useState(false);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [physicianAssignments, setPhysicianAssignments] = useState<Record<string, string>>({});
  const [isPhysicianDialogOpen, setIsPhysicianDialogOpen] = useState(false);
  const [physicianClinicId, setPhysicianClinicId] = useState<ClinicVisit["clinicType"] | null>(null);
  const [pendingPhysicianId, setPendingPhysicianId] = useState<string>("unassigned");
  const { markSubmitted: markPhysicianSubmitted } = useFormTelemetry(
    "clinic-physician",
    "Assign Clinic Physician",
    isPhysicianDialogOpen,
  );
  const CLINIC_PAGE_SIZE = 10;

  useEffect(() => {
    setClinicPage(1);
  }, [activeClinic, searchTerm]);

  useEffect(() => {
    let cancelled = false;
    const loadAssignments = async () => {
      try {
        const res = await apiFetchJson<{ success: boolean; data: Record<string, string> }>(
          "/api/v1/clinics/physicians",
        );
        if (cancelled) return;
        setPhysicianAssignments(res.data ?? {});
      } catch {
        if (cancelled) return;
        // Keep UI usable even if assignments endpoint fails.
        setPhysicianAssignments({});
      }
    };
    void loadAssignments();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadUsers = async () => {
      try {
        const res = await apiFetchJson<{ success: boolean; data: AuthUser[] }>("/api/v1/users");
        if (cancelled) return;
        setUsers(Array.isArray(res.data) ? res.data : []);
      } catch {
        if (cancelled) return;
        setUsers([]);
      }
    };
    void loadUsers();
    return () => {
      cancelled = true;
    };
  }, []);

  const visitsQuery = useClinicVisitsByTypeQuery(
    isClinicType(activeClinic) ? activeClinic : null,
    { page: clinicPage, limit: CLINIC_PAGE_SIZE, search: searchTerm },
  );
  const allVisitsQuery = useClinicVisitsByTypeQuery(
    isClinicType(activeClinic) ? activeClinic : null,
    { page: 1, limit: 500, search: "" },
  );
  const clinicVisits = visitsQuery.data?.data ?? [];
  const allClinicVisits = allVisitsQuery.data?.data ?? [];
  const clinicVisitsPagination = visitsQuery.data?.pagination ?? {
    total: 0,
    page: clinicPage,
    limit: CLINIC_PAGE_SIZE,
    pages: 1,
  };
  /** Initial load only — keep table rows visible while changing page (see `placeholderData` on clinic visits query). */
  const visitsTableLoading = visitsQuery.isLoading;
  const visitsTableRefreshing =
    visitsQuery.isFetching && !visitsQuery.isLoading && Boolean(visitsQuery.data);

  useEffect(() => {
    if (!isClinicType(activeClinic)) return;
    const totalPages = clinicVisitsPagination.pages ?? 0;
    if (totalPages <= 0) return;
    prefetchClinicVisitsPagesAhead(queryClient, activeClinic, {
      currentPage: clinicPage,
      totalPages,
      limit: CLINIC_PAGE_SIZE,
      search: searchTerm,
    });
  }, [
    activeClinic,
    clinicPage,
    clinicVisitsPagination.pages,
    queryClient,
    searchTerm,
  ]);

  const selectedClinic = CLINIC_META.find((c) => c.id === activeClinic);

  const physicianCandidatesByClinic = useMemo(() => {
    const map = new Map<ClinicVisit["clinicType"], AuthUser[]>();
    for (const clinic of CLINIC_META) {
      const candidates = users.filter(
        (u) => !u.isGuest && Array.isArray(u.clinicRoles) && u.clinicRoles.includes(clinic.id),
      );
      map.set(clinic.id, candidates);
    }
    return map;
  }, [users]);

  const physicianNameForClinic = (clinicId: ClinicVisit["clinicType"]) => {
    const candidates = physicianCandidatesByClinic.get(clinicId) ?? [];
    const assignedUserId = physicianAssignments[clinicId];
    if (assignedUserId) {
      const assigned = candidates.find((u) => u._id === assignedUserId);
      if (assigned) return assigned.displayName;
    }
    return "Unassigned";
  };

  const openPhysicianDialog = (clinicId: ClinicVisit["clinicType"]) => {
    const assigned = physicianAssignments[clinicId];
    setPhysicianClinicId(clinicId);
    setPendingPhysicianId(assigned || "unassigned");
    setIsPhysicianDialogOpen(true);
  };

  const handleSavePhysician = async () => {
    if (!physicianClinicId) return;
    setIsMutating(true);
    try {
      let nextAssignments: Record<string, string> = {};
      await runWithToast(
        async () => {
          const response = await apiFetch(`/api/v1/clinics/physicians/${physicianClinicId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              physicianUserId: pendingPhysicianId === "unassigned" ? "" : pendingPhysicianId,
            }),
          });
          const payload = (await response.json().catch(() => ({}))) as {
            success?: boolean;
            message?: string;
            data?: Record<string, string>;
          };
          if (!response.ok || !payload.success) {
            throw new Error(payload.message || "Failed to save physician assignment");
          }
          nextAssignments = payload.data ?? {};
        },
        {
          loading: "Saving physician assignment...",
          success: "Physician assignment saved",
          error: (err) => (err instanceof Error ? err.message : "Failed to save physician assignment"),
        },
      );
      setPhysicianAssignments(nextAssignments);
      markPhysicianSubmitted();
      setIsPhysicianDialogOpen(false);
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const visitRows = useMemo(() => {
    return clinicVisits.map((v) => ({
      visitId: v._id,
      patientCode: resolvePatientCode(
        v.patientId,
        adultPatients,
        pediatricPatients,
        v.patientCode
      ),
      name: v.patientName,
      time: formatLocalDateTime(v.visitDate || v.createdAt),
      diagnosis: Array.isArray(v.diagnosis) ? v.diagnosis : [],
      treatment: Array.isArray(v.treatment) ? v.treatment : [],
      patientId: v.patientId,
      clinicType: v.clinicType,
      status: v.status ?? "completed",
    }));
  }, [clinicVisits, adultPatients, pediatricPatients]);

  const renderClinicVisitStatusBadge = (status: string | undefined) => {
    const s = status ?? "completed";
    if (s === "check-again") {
      return (
        <Badge variant="orange" className="font-semibold">
          Need to check again
        </Badge>
      );
    }
    if (s === "follow-up") {
      return (
        <Badge variant="outline" className="border-blue-300 bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
          Follow-up
        </Badge>
      );
    }
    if (s === "referred") {
      return (
        <Badge variant="outline" className="border-violet-300 bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200">
          Referred
        </Badge>
      );
    }
    return (
      <Badge
        variant="default"
        className="border-transparent bg-green-500 text-white shadow-sm hover:bg-green-600 dark:bg-green-600 dark:text-white dark:hover:bg-green-600"
      >
        Completed
      </Badge>
    );
  };

  const eligibleFlaggedPatientIds = useMemo(() => {
    if (!selectedClinic) return undefined;
    const referralKey = CLINIC_TYPE_TO_REFERRAL_KEY[selectedClinic.id];
    if (!referralKey) return undefined;

    const existingPatientIds = new Set(
      clinicVisits
        .filter((v) => v.clinicType === selectedClinic.id)
        .map((v) => String(v.patientId))
    );

    const allPatients = [...adultPatients, ...pediatricPatients];
    return allPatients
      .filter((p) => {
        const referrals = (p as { referrals?: Record<string, boolean> }).referrals;
        return !!referrals?.[referralKey];
      })
      .filter((p) => !existingPatientIds.has(String(p._id)))
      .map((p) => p._id);
  }, [selectedClinic, clinicVisits, adultPatients, pediatricPatients]);

  const existingVisitByPatientId = useMemo(() => {
    const latestTsByPatient = new Map<string, string>();
    const map = new Map<
      string,
      {
        visitId: string;
        patientName: string;
        selectedDiagnoses: string[];
        selectedTreatments: string[];
      }
    >();
    for (const visit of allClinicVisits) {
      if (!visit.patientId) continue;
      const ts = visit.visitDate || visit.createdAt || "";
      const prevTs = latestTsByPatient.get(visit.patientId) || "";
      if (!map.has(visit.patientId) || ts > prevTs) {
        latestTsByPatient.set(visit.patientId, ts);
        map.set(visit.patientId, {
          visitId: visit._id,
          patientName: visit.patientName,
          selectedDiagnoses: Array.isArray(visit.diagnosis) ? visit.diagnosis : [],
          selectedTreatments: Array.isArray(visit.treatment) ? visit.treatment : [],
        });
      }
    }
    return map;
  }, [allClinicVisits]);

  const patientColumns = [
    {
      key: "expand",
      header: "",
      sortable: false,
      filterable: false,
      width: "w-10",
      render: (_value: unknown, row: { visitId: string }) =>
        expandedVisitIds.has(row.visitId) ? (
          <ChevronDown className="w-4 h-4 text-slate-600" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-600" />
        ),
    },
    {
      key: "patientCode",
      header: "Patient code",
      width: "w-40",
      render: (value: string) => (
        <span className="font-mono text-sm font-medium whitespace-nowrap">
          {value}
        </span>
      ),
    },
    {
      key: "name",
      header: "Name",
      width: "w-48",
      render: (value: string) => (
        <span className="font-medium text-sm text-slate-900">{value}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: "w-44",
      sortable: false,
      render: (value: string) => renderClinicVisitStatusBadge(value),
    },
    {
      key: "diagnosis",
      header: "Diagnosis",
      width: "flex-1",
      render: (value: string[]) => (
        <span className="text-sm text-slate-700">
          {Array.isArray(value) && value.length > 0 ? value.join(", ") : "—"}
        </span>
      ),
    },
    {
      key: "treatment",
      header: "Treatment Count",
      width: "w-28",
      sortable: false,
      render: (value: string[]) => (Array.isArray(value) ? value.length : 0),
    },
    {
      key: "time",
      header: "Created At",
      width: "w-48",
      render: (value: string) => (
        <span className="text-xs text-slate-600 whitespace-nowrap">{value}</span>
      ),
    },
    ...(canEdit
      ? [
          {
            key: "actions",
            header: "Remove",
            sortable: false,
            width: "w-24",
            render: (value: unknown, row: { visitId?: string; name: string }) => {
              void value;
              return row.visitId ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  disabled={isMutating}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeleteVisit(row.visitId as string, row.name);
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              ) : null;
            },
          },
        ]
      : []),
  ];

  const handleAddPatientSubmit = async (data: ClinicQueueSubmitPayload) => {
    if (!selectedClinic) return;
    const p = [...adultPatients, ...pediatricPatients].find(
      (x) => x._id === data.patientId
    );
    setIsMutating(true);
    try {
      if (editingVisit) {
        const outcome = data.visitOutcome ?? "completed";
        await runWithToast(
          () =>
            updateClinicVisitApi(editingVisit._id, {
              diagnosis: data.selectedDiagnoses,
              treatment: data.selectedTreatments,
              patientName: data.patientName,
              status: outcome === "check-again" ? "check-again" : "completed",
            }),
          {
            loading: "Updating clinic visit...",
            success:
              outcome === "check-again"
                ? `Saved — ${data.patientName} marked check again (labs / return)`
                : `Visit updated — ${data.patientName}`,
            error: "Failed to update visit",
          },
        );
      } else {
        const outcome = data.visitOutcome ?? "completed";
        await runWithToast(
          () =>
            createClinicVisitApi({
              patientId: data.patientId,
              patientName: data.patientName,
              patientCode: p?.patientCode,
              clinicType: selectedClinic.id,
              diagnosis: data.selectedDiagnoses,
              treatment: data.selectedTreatments,
              doctorName: "—",
              status: outcome === "check-again" ? "check-again" : "completed",
              visitDate: new Date().toISOString(),
            }),
          {
            loading: "Recording clinic visit...",
            success:
              outcome === "check-again"
                ? `Saved — ${data.patientName} marked check again (labs / return)`
                : `Visit recorded — ${data.patientName}`,
            error: "Failed to save visit",
          },
        );
      }
      setIsAddPatientFormOpen(false);
      setEditingVisit(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.clinics.statistics });
      void queryClient.invalidateQueries({ queryKey: ["clinics", "visits", selectedClinic.id] });
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleVisitRowClick = (row: {
    visitId?: string;
    patientId: string;
    name: string;
  }) => {
    if (!canEdit) return;
    if (!row.visitId) return;

    const visit = clinicVisits.find((v) => v._id === row.visitId);
    if (!visit) return;
    setFormSeed(null);
    setEditingVisit(visit);
    setIsAddPatientFormOpen(true);
  };

  const handleVisitFormOpenChange = (open: boolean) => {
    setIsAddPatientFormOpen(open);
    if (!open) {
      setEditingVisit(null);
      setFormSeed(null);
    }
  };

  const handleExistingPatientSelected = (visitId: string) => {
    if (!canEdit) return;
    const visit = allClinicVisits.find((v) => v._id === visitId);
    if (!visit) return;
    setFormSeed(null);
    setEditingVisit(visit);
  };

  const toggleVisitExpand = (row: { visitId: string }) => {
    setExpandedVisitIds((prev) => {
      const next = new Set(prev);
      if (next.has(row.visitId)) next.delete(row.visitId);
      else next.add(row.visitId);
      return next;
    });
  };

  const handleDeleteVisit = async (visitId: string, patientName: string) => {
    if (!canEdit) return;
    if (!confirm(`Permanently delete clinic visit for ${patientName}?`)) return;
    setIsMutating(true);
    try {
      await runWithToast(
        () => deleteClinicVisitApi(visitId),
        {
          loading: "Deleting clinic visit...",
          success: "Visit deleted",
          error: "Failed to delete visit",
        },
      );
      if (selectedClinic) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.clinics.statistics });
        void queryClient.invalidateQueries({ queryKey: ["clinics", "visits", selectedClinic.id] });
      }
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  if (selectedClinic) {
    const waiting =
      statistics?.visitsByClinic[selectedClinic.id] ?? visitRows.length;
    const avgWaitSelected = statistics?.averageWaitByClinic?.[selectedClinic.id];

    return (
      <div className="space-y-6 animate-in fade-in duration-300">
        <div className="flex items-center justify-between bg-white p-6 rounded-xl border border-slate-100 shadow-sm">
          <div className="flex items-center gap-4">
            <div
              className={`p-3 rounded-xl ${selectedClinic.color
                .replace("text-", "bg-")
                .replace("100", "50")}`}
            >
              <selectedClinic.icon
                className={`w-8 h-8 ${selectedClinic.color.split(" ")[1]}`}
              />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                {selectedClinic.name}
              </h1>
              <div className="flex items-center gap-3 text-sm text-slate-500 mt-1">
                <span className="flex items-center gap-1">
                  <Users className="w-4 h-4" /> {waiting} visits recorded
                </span>
                <span className="w-1 h-1 rounded-full bg-slate-300" />
                <span>
                  Avg wait: {typeof avgWaitSelected === "number" ? formatWaitSeconds(avgWaitSelected) : "—"}
                </span>
                <span className="inline-flex items-center gap-2">
                  Physician: {physicianNameForClinic(selectedClinic.id)}
                  {canEdit ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={() => openPhysicianDialog(selectedClinic.id)}
                    >
                      <Pencil className="w-3 h-3 mr-1" />
                      Edit
                    </Button>
                  ) : null}
                </span>
              </div>
            </div>
          </div>
          {canEdit && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCatalogEditorOpen(true)}
                disabled={isMutating}
              >
                <Settings2 className="w-4 h-4 mr-2" />
                Edit diagnosis list
              </Button>
              <Button
                onClick={() => {
                  setEditingVisit(null);
                  setFormSeed(null);
                  setIsAddPatientFormOpen(true);
                }}
                disabled={isMutating}
                className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add visit
              </Button>
            </div>
          )}
        </div>

        <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
          <CardHeader className="border-b border-slate-100 px-6 py-4">
            <CardTitle className="text-lg font-bold text-slate-900">
              Visits
            </CardTitle>
            <p className="text-sm text-slate-500">
              Loaded from the clinic API for this specialty
            </p>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable
              columns={patientColumns}
              data={visitRows}
              searchable
              manualPagination
              pageSize={CLINIC_PAGE_SIZE}
              currentPage={clinicPage}
              totalPages={clinicVisitsPagination.pages || 1}
              totalItems={clinicVisitsPagination.total || visitRows.length}
              onPageChange={(page) => setClinicPage(page)}
              searchValue={searchTerm}
              onSearchChange={setSearchTerm}
              isLoading={visitsTableLoading}
              isRefreshing={visitsTableRefreshing}
              expandToggleColumnKey="expand"
              onToggleRowExpanded={toggleVisitExpand}
              onRowClick={canEdit ? handleVisitRowClick : undefined}
              rowKey="visitId"
              isRowExpanded={(row) => expandedVisitIds.has(row.visitId)}
              renderSubRow={(row) => (
                <div className="py-1">
                  {Array.isArray(row.treatment) && row.treatment.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {row.treatment.map((treatment: string, idx: number) => (
                        <Badge
                          key={`${row.visitId}-${idx}`}
                          variant="outline"
                          className="text-xs bg-green-50 text-green-700 border-green-200"
                        >
                          {treatment}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-sm text-slate-500">No treatments listed</span>
                  )}
                </div>
              )}
            />
          </CardContent>
        </Card>

        <AddPatientToClinicForm
          open={isAddPatientFormOpen}
          onOpenChange={handleVisitFormOpenChange}
          onSubmit={handleAddPatientSubmit}
          clinicName={selectedClinic.name}
          clinicType={selectedClinic.id}
          isSubmitting={isMutating}
          mode={editingVisit ? "edit" : "add"}
          initialData={
            editingVisit
              ? {
                  patientId: editingVisit.patientId,
                  patientName: editingVisit.patientName,
                  selectedDiagnoses: editingVisit.diagnosis,
                  selectedTreatments: editingVisit.treatment,
                }
              : formSeed ?? undefined
          }
          allowedPatientIds={editingVisit ? undefined : eligibleFlaggedPatientIds}
          existingVisitByPatientId={existingVisitByPatientId}
          onExistingPatientSelected={handleExistingPatientSelected}
        />
        <ClinicCatalogEditor
          open={isCatalogEditorOpen}
          onOpenChange={setIsCatalogEditorOpen}
          clinicType={selectedClinic.id}
          clinicName={selectedClinic.name}
        />
        <Dialog open={isPhysicianDialogOpen} onOpenChange={setIsPhysicianDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Assign Physician</DialogTitle>
              <DialogDescription>
                Select a physician from users who already have access to this clinic.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Select value={pendingPhysicianId} onValueChange={setPendingPhysicianId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose physician" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {(physicianClinicId
                    ? physicianCandidatesByClinic.get(physicianClinicId) ?? []
                    : []
                  ).map((user) => (
                    <SelectItem key={user._id} value={user._id}>
                      {user.displayName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsPhysicianDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={handleSavePhysician}>
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Medical Clinics
        </h1>
        <p className="text-slate-500 mt-1">
          Visit counts from recorded visits (open a clinic from the sidebar)
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {CLINIC_META.map((clinic) => {
          const Icon = clinic.icon;
          const count = statistics?.visitsByClinic[clinic.id] ?? 0;
          const avgWait = statistics?.averageWaitByClinic?.[clinic.id];

          return (
            <Card
              key={clinic.id}
              className="bg-white border-slate-100 shadow-sm hover:shadow-md hover:border-slate-200 transition-all duration-200 group"
            >
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-4">
                  <div
                    className={`p-3 rounded-xl transition-colors group-hover:scale-105 duration-200 ${clinic.color.replace("text-", "bg-").split(" ")[0]}`}
                  >
                    <Icon className={`w-6 h-6 ${clinic.color.split(" ")[1]}`} />
                  </div>
                  <Badge
                    variant="outline"
                    className="bg-white font-normal text-green-600 border-green-200 bg-green-50"
                  >
                    Active
                  </Badge>
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 text-lg group-hover:text-primary transition-colors">
                    {clinic.name}
                  </h3>
                  <div className="mt-1 inline-flex items-center gap-2">
                    <p className="text-sm text-slate-500 font-medium">
                      Physician: {physicianNameForClinic(clinic.id)}
                    </p>
                    {canEdit ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-xs"
                        onClick={() => openPhysicianDialog(clinic.id)}
                      >
                        <Pencil className="w-3 h-3 mr-1" />
                        Edit
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-50 grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                      Visits
                    </p>
                    <p className="text-xl font-bold text-slate-900 mt-0.5">
                      {count}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                      Wait
                    </p>
                    <p className="text-sm font-bold text-slate-700 mt-1.5 flex items-center justify-end gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {typeof avgWait === "number" ? formatWaitSeconds(avgWait) : "—"}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Dialog open={isPhysicianDialogOpen} onOpenChange={setIsPhysicianDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Physician</DialogTitle>
            <DialogDescription>
              Select a physician from users who already have access to this clinic.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Select value={pendingPhysicianId} onValueChange={setPendingPhysicianId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose physician" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {(physicianClinicId
                  ? physicianCandidatesByClinic.get(physicianClinicId) ?? []
                  : []
                ).map((user) => (
                  <SelectItem key={user._id} value={user._id}>
                    {user.displayName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsPhysicianDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSavePhysician}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}


