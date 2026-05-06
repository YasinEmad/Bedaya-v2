import { useQuery } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { apiFetchJson } from "./api";
import { fetchMedicinesList } from "./pharmacyApi";
import type {
  AdultPatient,
  ApiPagination,
  ClinicStatistics,
  ClinicType,
  ClinicVisit,
  DispensingRecord,
  ExportPreset,
  ExportSchemaCatalog,
  LabStatistics,
  LabTest,
  Medicine,
  PediatricPatient,
  ReportConfig,
  ReportSummary,
} from "./types/domain";
import {
  DEFAULT_ADULT_COMPLAINTS,
  DEFAULT_PEDIATRIC_COMPLAINTS,
} from "../constants/commonFormDefaults";

export type AuditLog = {
  id: string;
  at: string;
  domain: "patients" | "labs" | "pharmacy" | "clinics";
  action: "create" | "update" | "delete";
  entity: string;
  entityId?: string;
  message: string;
  actorId: string;
  actorEmail: string;
  actorDisplayName?: string;
};

export type FormTelemetryOutcome = "submitted" | "cancelled" | "abandoned" | "open";

export type FormTelemetryRow = {
  id: string;
  sessionId: string;
  formId: string;
  formLabel: string;
  userId: string;
  userEmail: string;
  userDisplayName: string | null;
  openedAt: string;
  closedAt: string | null;
  durationMs: number | null;
  outcome: FormTelemetryOutcome;
};

export type FormTelemetryAggregates = {
  totalOpens: number;
  totalSubmitted: number;
  totalCancelled: number;
  totalAbandoned: number;
  totalOpen: number;
  averageDurationMs: number;
  topFormId: string | null;
  topFormLabel: string | null;
  totalsByForm: Array<{
    formId: string;
    formLabel: string;
    opens: number;
    totalDurationMs: number;
    avgDurationMs: number;
  }>;
  totalsByUser: Array<{
    userId: string;
    userEmail: string;
    userDisplayName: string | null;
    opens: number;
    totalDurationMs: number;
  }>;
  outcomeBreakdown: Array<{ outcome: FormTelemetryOutcome; count: number }>;
  perFormPerUser: Array<{
    formId: string;
    formLabel: string;
    userId: string;
    userDisplayName: string | null;
    userEmail: string;
    totalDurationMs: number;
  }>;
};

export type FormTelemetryResponse = {
  rows: FormTelemetryRow[];
  aggregates: FormTelemetryAggregates;
};

type PaginationInfo = {
  total: number;
  page: number;
  limit: number;
  pages: number;
};

type ApiListResponse<T> = {
  success: boolean;
  data: T[];
  message?: string;
  pagination: PaginationInfo;
};

type ApiDataResponse<T> = {
  success: boolean;
  data: T;
  message?: string;
};

export type LabsStatusFilter = "in" | "out" | "all";

async function fetchJson<T>(url: string): Promise<T> {
  return apiFetchJson<T>(url);
}

function appendUnique(existing: string[], value: string) {
  if (existing.some((item) => item.toLowerCase() === value.toLowerCase())) {
    return existing;
  }
  return [...existing, value];
}

function mergeComplaintLists(defaults: string[], api: string[]) {
  return api.reduce((acc, item) => appendUnique(acc, item), [...defaults]);
}

export const queryKeys = {
  patients: {
    all: ["patients"] as const,
    adults: (params: { page: number; limit: number; search: string }) =>
      ["patients", "adults", params] as const,
    pediatrics: (params: { page: number; limit: number; search: string }) =>
      ["patients", "pediatrics", params] as const,
  },
  common: {
    adultComplaints: ["common", "complaints", "adult"] as const,
    pediatricComplaints: ["common", "complaints", "pediatric"] as const,
  },
  labs: {
    all: ["labs"] as const,
    statistics: ["labs", "statistics"] as const,
    recent: (params: {
      page: number;
      limit: number;
      search: string;
      testType?: LabTest["testType"] | "";
      includeFinished?: boolean;
      statusFilter?: LabsStatusFilter;
    }) =>
      ["labs", "recent", params] as const,
    patient: (patientId: string) => ["labs", "patient", patientId] as const,
  },
  clinics: {
    all: ["clinics"] as const,
    statistics: ["clinics", "statistics"] as const,
    patient: (patientId: string) => ["clinics", "patient", patientId] as const,
    visitsByType: (
      clinicType: string,
      params: { page: number; limit: number; search: string },
    ) => ["clinics", "visits", clinicType, params] as const,
  },
  pharmacy: {
    all: ["pharmacy"] as const,
    /** Sidebar / coarse medicine list */
    medicines: ["pharmacy", "medicines"] as const,
    medicinesList: (params: { search: string; page: number; limit: number }) =>
      ["pharmacy", "medicines", "list", params] as const,
    dispensingHistory: (params: { page: number; limit: number; search: string }) =>
      ["pharmacy", "dispensing", "history", params] as const,
  },
  clinicCatalog: {
    diagnoses: (clinicType: ClinicType) => ["clinicCatalog", "diagnoses", clinicType] as const,
  },
  logs: {
    all: ["logs"] as const,
    list: (limit: number) => ["logs", "list", limit] as const,
  },
  telemetry: {
    all: ["telemetry"] as const,
    forms: (params: { from: string | null; to: string | null }) =>
      ["telemetry", "forms", params] as const,
  },
  report: {
    all: ["report"] as const,
    config: ["report", "config"] as const,
    summary: (params: { from: string | null; to: string | null }) =>
      ["report", "summary", params] as const,
  },
  exports: {
    all: ["exports"] as const,
    schema: ["exports", "schema"] as const,
    presets: ["exports", "presets"] as const,
  },
};

/** Params object embedded as the last segment of paginated query keys */
type PaginatedQueryParams = {
  page: number;
  limit: number;
  search: string;
  testType?: string;
  includeFinished?: boolean;
  statusFilter?: LabsStatusFilter;
};

function readPaginatedKeyTail(queryKey: readonly unknown[]): PaginatedQueryParams | undefined {
  const tail = queryKey[queryKey.length - 1];
  if (!tail || typeof tail !== "object") return undefined;
  const o = tail as Record<string, unknown>;
  if (typeof o.page !== "number" || typeof o.limit !== "number" || typeof o.search !== "string") {
    return undefined;
  }
  return {
    page: o.page,
    limit: o.limit,
    search: o.search,
    testType: typeof o.testType === "string" ? o.testType : undefined,
    includeFinished: typeof o.includeFinished === "boolean" ? o.includeFinished : undefined,
    statusFilter:
      o.statusFilter === "in" || o.statusFilter === "out" || o.statusFilter === "all"
        ? o.statusFilter
        : undefined,
  };
}

/** Keep prior rows while page changes; drop placeholder when `search` changes or prefix does not match */
function keepPaginatedPlaceholderData<T>(
  normalized: PaginatedQueryParams,
  previousData: T | undefined,
  previousQuery: { queryKey: readonly unknown[] },
  matchPrefix: (key: readonly unknown[]) => boolean,
): T | undefined {
  if (!previousData) return undefined;
  const key = previousQuery.queryKey;
  if (!Array.isArray(key) || !matchPrefix(key)) return undefined;
  const prev = readPaginatedKeyTail(key);
  if (!prev) return undefined;
  if (prev.search !== normalized.search) return undefined;
  if ((prev.testType ?? "") !== (normalized.testType ?? "")) return undefined;
  if ((prev.includeFinished ?? true) !== (normalized.includeFinished ?? true)) return undefined;
  if ((prev.statusFilter ?? "in") !== (normalized.statusFilter ?? "in")) return undefined;
  return previousData;
}

export function useAdultPatientsQuery(
  params: { page?: number; limit?: number; search?: string; enabled?: boolean } = {},
) {
  const { enabled = true, ...rest } = params;
  const normalized = {
    page: rest.page ?? 1,
    limit: rest.limit ?? 20,
    search: rest.search ?? "",
  };
  return useQuery({
    queryKey: queryKeys.patients.adults(normalized),
    enabled,
    placeholderData: (previousData, previousQuery) =>
      keepPaginatedPlaceholderData(normalized, previousData, previousQuery, (key) => key[0] === "patients" && key[1] === "adults"),
    queryFn: () =>
      fetchJson<ApiListResponse<AdultPatient>>(
        `/api/v1/patients/adults?page=${normalized.page}&limit=${normalized.limit}&search=${encodeURIComponent(normalized.search)}`,
      ),
  });
}

export function usePediatricPatientsQuery(
  params: { page?: number; limit?: number; search?: string; enabled?: boolean } = {},
) {
  const { enabled = true, ...rest } = params;
  const normalized = {
    page: rest.page ?? 1,
    limit: rest.limit ?? 20,
    search: rest.search ?? "",
  };
  return useQuery({
    queryKey: queryKeys.patients.pediatrics(normalized),
    enabled,
    placeholderData: (previousData, previousQuery) =>
      keepPaginatedPlaceholderData(normalized, previousData, previousQuery, (key) => key[0] === "patients" && key[1] === "pediatrics"),
    queryFn: () =>
      fetchJson<ApiListResponse<PediatricPatient>>(
        `/api/v1/patients/pediatrics?page=${normalized.page}&limit=${normalized.limit}&search=${encodeURIComponent(normalized.search)}`,
      ),
  });
}

export function useAdultComplaintsQuery() {
  return useQuery({
    queryKey: queryKeys.common.adultComplaints,
    queryFn: async () => {
      const api = await apiFetchJson<string[]>("/api/v1/common/complaints/adult");
      return mergeComplaintLists(DEFAULT_ADULT_COMPLAINTS, api);
    },
  });
}

export function usePediatricComplaintsQuery() {
  return useQuery({
    queryKey: queryKeys.common.pediatricComplaints,
    queryFn: async () => {
      const api = await apiFetchJson<string[]>("/api/v1/common/complaints/pediatric");
      return mergeComplaintLists(DEFAULT_PEDIATRIC_COMPLAINTS, api);
    },
  });
}

export function useLabStatisticsQuery() {
  return useQuery({
    queryKey: queryKeys.labs.statistics,
    queryFn: () => fetchJson<ApiDataResponse<LabStatistics>>("/api/v1/labs/statistics"),
  });
}

export function useRecentLabTestsQuery(params: {
  page?: number;
  limit?: number;
  search?: string;
  testType?: LabTest["testType"] | "";
  includeFinished?: boolean;
  statusFilter?: LabsStatusFilter;
}) {
  const normalized = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    search: params.search ?? "",
    testType: params.testType ?? "",
    includeFinished: params.includeFinished ?? true,
    statusFilter: params.statusFilter ?? "in",
  };
  return useQuery({
    queryKey: queryKeys.labs.recent(normalized),
    placeholderData: (previousData, previousQuery) =>
      keepPaginatedPlaceholderData(normalized, previousData, previousQuery, (key) => key[0] === "labs" && key[1] === "recent"),
    queryFn: () =>
      fetchJson<{ data: LabTest[]; pagination?: ApiPagination }>(
        `/api/v1/labs/recent?page=${normalized.page}&limit=${normalized.limit}&search=${encodeURIComponent(normalized.search)}&testType=${encodeURIComponent(normalized.testType)}&includeFinished=${normalized.includeFinished}&statusFilter=${normalized.statusFilter}`,
      ),
  });
}

export function usePatientLabTestsQuery(patientId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: patientId ? queryKeys.labs.patient(patientId) : ["labs", "patient", "none"],
    enabled: Boolean(patientId) && enabled,
    queryFn: () => fetchJson<ApiDataResponse<LabTest[]>>(`/api/v1/labs/patient/${patientId}`),
  });
}

export function useClinicStatisticsQuery() {
  return useQuery({
    queryKey: queryKeys.clinics.statistics,
    queryFn: () => fetchJson<ApiDataResponse<ClinicStatistics>>("/api/v1/clinics/statistics"),
  });
}

export function usePatientClinicVisitsQuery(patientId: string | null | undefined) {
  return useQuery({
    queryKey: patientId ? queryKeys.clinics.patient(patientId) : ["clinics", "patient", "none"],
    enabled: !!patientId,
    queryFn: () => fetchJson<ApiListResponse<ClinicVisit>>(`/api/v1/clinics/patient/${patientId}`),
  });
}

export function useClinicVisitsByTypeQuery(
  clinicType: ClinicType | null | undefined,
  params: { page?: number; limit?: number; search?: string } = {},
) {
  const normalized = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    search: params.search ?? "",
  };
  return useQuery({
    queryKey:
      clinicType != null && clinicType !== ""
        ? queryKeys.clinics.visitsByType(clinicType, normalized)
        : ["clinics", "visits", "none"],
    enabled: !!clinicType,
    // Keep rows while page changes; clear when clinic or search changes.
    placeholderData: (previousData, previousQuery) => {
      if (!previousData || !clinicType) return undefined;
      const key = previousQuery.queryKey;
      if (!Array.isArray(key) || key[0] !== "clinics" || key[1] !== "visits") return undefined;
      const prevClinic = key[2];
      if (prevClinic !== clinicType) return undefined;
      const prevParams = readPaginatedKeyTail(key);
      if (!prevParams || prevParams.search !== normalized.search) return undefined;
      return previousData;
    },
    queryFn: () =>
      fetchJson<{ data: ClinicVisit[]; pagination?: ApiPagination }>(
        `/api/v1/clinics/type/${clinicType}?page=${normalized.page}&limit=${normalized.limit}&search=${encodeURIComponent(normalized.search)}`,
      ),
  });
}

export function useMedicinesQuery(opts?: { enabled?: boolean }) {
  const enabled = opts?.enabled ?? true;
  return useQuery({
    queryKey: queryKeys.pharmacy.medicines,
    enabled,
    queryFn: async () => {
      const r = await fetchMedicinesList({ search: "" });
      return { success: true as const, data: r.data } satisfies ApiDataResponse<Medicine[]>;
    },
  });
}

export function usePharmacyMedicinesListQuery(params: {
  search: string;
  page: number;
  limit: number;
}) {
  const normalized = {
    search: params.search,
    page: params.page,
    limit: params.limit,
  };
  return useQuery({
    queryKey: queryKeys.pharmacy.medicinesList(normalized),
    placeholderData: (previousData, previousQuery) =>
      keepPaginatedPlaceholderData(normalized, previousData, previousQuery, (key) => key[0] === "pharmacy" && key[1] === "medicines" && key[2] === "list"),
    queryFn: () => fetchMedicinesList(normalized),
  });
}

export function useDispensingHistoryQuery(params: {
  page?: number;
  limit?: number;
  search?: string;
  fetchAll?: boolean;
}) {
  const normalized = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    search: params.search ?? "",
    fetchAll: params.fetchAll ?? false,
  };
  return useQuery({
    queryKey: queryKeys.pharmacy.dispensingHistory(normalized),
    placeholderData: (previousData, previousQuery) =>
      keepPaginatedPlaceholderData(normalized, previousData, previousQuery, (key) => key[0] === "pharmacy" && key[1] === "dispensing" && key[2] === "history"),
    queryFn: async () => {
      if (!normalized.fetchAll) {
        return fetchJson<{ data: DispensingRecord[]; pagination?: ApiPagination }>(
          `/api/v1/pharmacy/dispensing/history?page=${normalized.page}&limit=${normalized.limit}&search=${encodeURIComponent(normalized.search)}`,
        );
      }

      const pageLimit = 200;
      let page = 1;
      let pages = 1;
      const allRows: DispensingRecord[] = [];

      do {
        const payload = await fetchJson<{ data: DispensingRecord[]; pagination?: ApiPagination }>(
          `/api/v1/pharmacy/dispensing/history?page=${page}&limit=${pageLimit}&search=${encodeURIComponent(normalized.search)}`,
        );
        allRows.push(...(payload.data ?? []));
        pages = payload.pagination?.pages ?? 1;
        page += 1;
      } while (page <= pages);

      return {
        data: allRows,
        pagination: {
          total: allRows.length,
          page: 1,
          limit: allRows.length || 1,
          pages: 1,
        },
      };
    },
  });
}

export function useClinicDiagnosesQuery(clinicType: ClinicType | null | undefined, enabled = true) {
  return useQuery({
    queryKey:
      clinicType != null && clinicType !== ""
        ? queryKeys.clinicCatalog.diagnoses(clinicType)
        : ["clinicCatalog", "diagnoses", "none"],
    enabled: !!clinicType && enabled,
    queryFn: () =>
      apiFetchJson<{ data: string[] }>(`/api/v1/common/clinic-catalog/${clinicType}/diagnoses`),
  });
}

export function useAuditLogsQuery(limit = 200) {
  return useQuery({
    queryKey: queryKeys.logs.list(limit),
    queryFn: () => fetchJson<ApiDataResponse<AuditLog[]>>(`/api/v1/logs?limit=${limit}`),
  });
}

export function useFormTelemetryQuery(params: {
  from: string | null;
  to: string | null;
  enabled?: boolean;
}) {
  const enabled = params.enabled ?? true;
  return useQuery({
    queryKey: queryKeys.telemetry.forms({ from: params.from, to: params.to }),
    enabled,
    refetchInterval: 30_000,
    queryFn: () => {
      const search = new URLSearchParams();
      if (params.from) search.set("from", params.from);
      if (params.to) search.set("to", params.to);
      search.set("limit", "1000");
      return fetchJson<ApiDataResponse<FormTelemetryResponse>>(
        `/api/v1/telemetry/forms?${search.toString()}`,
      );
    },
  });
}

export function useReportConfigQuery() {
  return useQuery({
    queryKey: queryKeys.report.config,
    queryFn: () => fetchJson<ApiDataResponse<ReportConfig>>("/api/v1/report/config"),
  });
}

export function useReportSummaryQuery(params: { from: string | null; to: string | null; enabled?: boolean }) {
  const enabled = params.enabled ?? true;
  return useQuery({
    queryKey: queryKeys.report.summary({ from: params.from, to: params.to }),
    enabled: enabled && Boolean(params.from && params.to),
    queryFn: () =>
      fetchJson<ApiDataResponse<ReportSummary>>(
        `/api/v1/report/summary?from=${encodeURIComponent(params.from || "")}&to=${encodeURIComponent(params.to || "")}`,
      ),
  });
}

export function useExportSchemaQuery(opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.exports.schema,
    enabled: opts?.enabled ?? true,
    staleTime: 60_000,
    queryFn: () => fetchJson<ApiDataResponse<ExportSchemaCatalog>>(`/api/v1/exports/schema`),
  });
}

export function useExportPresetsQuery(opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.exports.presets,
    enabled: opts?.enabled ?? true,
    queryFn: () => fetchJson<ApiDataResponse<ExportPreset[]>>(`/api/v1/exports/presets`),
  });
}

/** Prefetch the next N list pages (current+1 … current+N) so pagination feels instant. */
export const PREFETCH_AHEAD_PAGE_COUNT = 3;

type PrefetchAheadOpts = {
  currentPage: number;
  totalPages: number;
  limit: number;
  search: string;
  testType?: LabTest["testType"] | "";
  includeFinished?: boolean;
  statusFilter?: LabsStatusFilter;
};

export function prefetchAdultPatientsPagesAhead(queryClient: QueryClient, opts: PrefetchAheadOpts) {
  for (let offset = 1; offset <= PREFETCH_AHEAD_PAGE_COUNT; offset++) {
    const page = opts.currentPage + offset;
    if (page > opts.totalPages) break;
    void queryClient.prefetchQuery({
      queryKey: queryKeys.patients.adults({ page, limit: opts.limit, search: opts.search }),
      queryFn: () =>
        fetchJson<ApiListResponse<AdultPatient>>(
          `/api/v1/patients/adults?page=${page}&limit=${opts.limit}&search=${encodeURIComponent(opts.search)}`,
        ),
    });
  }
}

export function prefetchPediatricPatientsPagesAhead(queryClient: QueryClient, opts: PrefetchAheadOpts) {
  for (let offset = 1; offset <= PREFETCH_AHEAD_PAGE_COUNT; offset++) {
    const page = opts.currentPage + offset;
    if (page > opts.totalPages) break;
    void queryClient.prefetchQuery({
      queryKey: queryKeys.patients.pediatrics({ page, limit: opts.limit, search: opts.search }),
      queryFn: () =>
        fetchJson<ApiListResponse<PediatricPatient>>(
          `/api/v1/patients/pediatrics?page=${page}&limit=${opts.limit}&search=${encodeURIComponent(opts.search)}`,
        ),
    });
  }
}

export function prefetchRecentLabTestsPagesAhead(queryClient: QueryClient, opts: PrefetchAheadOpts) {
  const testType = opts.testType ?? "";
  const includeFinished = opts.includeFinished ?? true;
  const statusFilter = opts.statusFilter ?? "in";
  for (let offset = 1; offset <= PREFETCH_AHEAD_PAGE_COUNT; offset++) {
    const page = opts.currentPage + offset;
    if (page > opts.totalPages) break;
    void queryClient.prefetchQuery({
      queryKey: queryKeys.labs.recent({
        page,
        limit: opts.limit,
        search: opts.search,
        testType,
        includeFinished,
        statusFilter,
      }),
      queryFn: () =>
        fetchJson<{ data: LabTest[]; pagination?: ApiPagination }>(
          `/api/v1/labs/recent?page=${page}&limit=${opts.limit}&search=${encodeURIComponent(opts.search)}&testType=${encodeURIComponent(testType)}&includeFinished=${includeFinished}&statusFilter=${statusFilter}`,
        ),
    });
  }
}

export function prefetchClinicVisitsPagesAhead(
  queryClient: QueryClient,
  clinicType: ClinicType,
  opts: PrefetchAheadOpts,
) {
  for (let offset = 1; offset <= PREFETCH_AHEAD_PAGE_COUNT; offset++) {
    const page = opts.currentPage + offset;
    if (page > opts.totalPages) break;
    void queryClient.prefetchQuery({
      queryKey: queryKeys.clinics.visitsByType(clinicType, {
        page,
        limit: opts.limit,
        search: opts.search,
      }),
      queryFn: () =>
        fetchJson<{ data: ClinicVisit[]; pagination?: ApiPagination }>(
          `/api/v1/clinics/type/${clinicType}?page=${page}&limit=${opts.limit}&search=${encodeURIComponent(opts.search)}`,
        ),
    });
  }
}

export function prefetchDispensingHistoryPagesAhead(queryClient: QueryClient, opts: PrefetchAheadOpts) {
  for (let offset = 1; offset <= PREFETCH_AHEAD_PAGE_COUNT; offset++) {
    const page = opts.currentPage + offset;
    if (page > opts.totalPages) break;
    void queryClient.prefetchQuery({
      queryKey: queryKeys.pharmacy.dispensingHistory({ page, limit: opts.limit, search: opts.search }),
      queryFn: () =>
        fetchJson<{ data: DispensingRecord[]; pagination?: ApiPagination }>(
          `/api/v1/pharmacy/dispensing/history?page=${page}&limit=${opts.limit}&search=${encodeURIComponent(opts.search)}`,
        ),
    });
  }
}

export function prefetchPharmacyMedicinesListPagesAhead(queryClient: QueryClient, opts: PrefetchAheadOpts) {
  for (let offset = 1; offset <= PREFETCH_AHEAD_PAGE_COUNT; offset++) {
    const page = opts.currentPage + offset;
    if (page > opts.totalPages) break;
    const params = { search: opts.search, page, limit: opts.limit };
    void queryClient.prefetchQuery({
      queryKey: queryKeys.pharmacy.medicinesList(params),
      queryFn: () => fetchMedicinesList(params),
    });
  }
}
