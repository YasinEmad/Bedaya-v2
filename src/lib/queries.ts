import { useQuery } from "@tanstack/react-query";
import { apiFetchJson } from "./api";
import { fetchMedicinesList } from "./pharmacyApi";
import type {
  AdultPatient,
  ApiPagination,
  ClinicStatistics,
  ClinicType,
  ClinicVisit,
  DispensingRecord,
  LabStatistics,
  LabTest,
  Medicine,
  PediatricPatient,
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
    recent: (params: { page: number; limit: number; search: string }) =>
      ["labs", "recent", params] as const,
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
};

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
}) {
  const normalized = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    search: params.search ?? "",
  };
  return useQuery({
    queryKey: queryKeys.labs.recent(normalized),
    queryFn: () =>
      fetchJson<{ data: LabTest[]; pagination?: ApiPagination }>(
        `/api/v1/labs/recent?page=${normalized.page}&limit=${normalized.limit}&search=${encodeURIComponent(normalized.search)}`,
      ),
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
      const r = await fetchMedicinesList({ search: "", page: 1, limit: 500 });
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
    queryFn: () => fetchMedicinesList(normalized),
  });
}

export function useDispensingHistoryQuery(params: {
  page?: number;
  limit?: number;
  search?: string;
}) {
  const normalized = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
    search: params.search ?? "",
  };
  return useQuery({
    queryKey: queryKeys.pharmacy.dispensingHistory(normalized),
    queryFn: () =>
      fetchJson<{ data: DispensingRecord[]; pagination?: ApiPagination }>(
        `/api/v1/pharmacy/dispensing/history?page=${normalized.page}&limit=${normalized.limit}&search=${encodeURIComponent(normalized.search)}`,
      ),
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
