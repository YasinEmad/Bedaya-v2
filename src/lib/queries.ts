import { useQuery } from '@tanstack/react-query';
import { apiFetchJson } from './api';
import type { AdultPatient, PediatricPatient } from '../store/slices/patientsSlice';
import type { ClinicStatistics, ClinicVisit } from '../store/slices/clinicsSlice';
import type { LabStatistics } from '../store/slices/labsSlice';
import type { Medicine, PharmacyStatistics } from '../store/slices/pharmacySlice';

export type AuditLog = {
  id: string;
  at: string;
  domain: 'patients' | 'labs' | 'pharmacy' | 'clinics';
  action: 'create' | 'update' | 'delete';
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

export const queryKeys = {
  patients: {
    all: ['patients'] as const,
    adults: (params: { page: number; limit: number; search: string }) =>
      ['patients', 'adults', params] as const,
    pediatrics: (params: { page: number; limit: number; search: string }) =>
      ['patients', 'pediatrics', params] as const,
  },
  labs: {
    all: ['labs'] as const,
    statistics: ['labs', 'statistics'] as const,
  },
  clinics: {
    all: ['clinics'] as const,
    statistics: ['clinics', 'statistics'] as const,
    patient: (patientId: string) => ['clinics', 'patient', patientId] as const,
  },
  pharmacy: {
    all: ['pharmacy'] as const,
    medicines: ['pharmacy', 'medicines'] as const,
    statistics: ['pharmacy', 'statistics'] as const,
  },
  logs: {
    all: ['logs'] as const,
    list: (limit: number) => ['logs', 'list', limit] as const,
  },
};

export function useAdultPatientsQuery(
  params: { page?: number; limit?: number; search?: string } = {},
) {
  const normalized = {
    page: params.page ?? 1,
    limit: params.limit ?? 20,
    search: params.search ?? '',
  };
  return useQuery({
    queryKey: queryKeys.patients.adults(normalized),
    queryFn: () =>
      fetchJson<ApiListResponse<AdultPatient>>(
        `/api/v1/patients/adults?page=${normalized.page}&limit=${normalized.limit}&search=${encodeURIComponent(normalized.search)}`,
      ),
  });
}

export function usePediatricPatientsQuery(
  params: { page?: number; limit?: number; search?: string } = {},
) {
  const normalized = {
    page: params.page ?? 1,
    limit: params.limit ?? 20,
    search: params.search ?? '',
  };
  return useQuery({
    queryKey: queryKeys.patients.pediatrics(normalized),
    queryFn: () =>
      fetchJson<ApiListResponse<PediatricPatient>>(
        `/api/v1/patients/pediatrics?page=${normalized.page}&limit=${normalized.limit}&search=${encodeURIComponent(normalized.search)}`,
      ),
  });
}

export function useLabStatisticsQuery() {
  return useQuery({
    queryKey: queryKeys.labs.statistics,
    queryFn: () => fetchJson<ApiDataResponse<LabStatistics>>('/api/v1/labs/statistics'),
  });
}

export function useClinicStatisticsQuery() {
  return useQuery({
    queryKey: queryKeys.clinics.statistics,
    queryFn: () => fetchJson<ApiDataResponse<ClinicStatistics>>('/api/v1/clinics/statistics'),
  });
}

export function usePatientClinicVisitsQuery(patientId: string | null | undefined) {
  return useQuery({
    queryKey: patientId ? queryKeys.clinics.patient(patientId) : ['clinics', 'patient', 'none'],
    enabled: !!patientId,
    queryFn: () => fetchJson<ApiListResponse<ClinicVisit>>(`/api/v1/clinics/patient/${patientId}`),
  });
}

export function useMedicinesQuery() {
  return useQuery({
    queryKey: queryKeys.pharmacy.medicines,
    queryFn: () => fetchJson<ApiDataResponse<Medicine[]>>('/api/v1/pharmacy/medicines'),
  });
}

export function usePharmacyStatisticsQuery() {
  return useQuery({
    queryKey: queryKeys.pharmacy.statistics,
    queryFn: () => fetchJson<ApiDataResponse<PharmacyStatistics>>('/api/v1/pharmacy/statistics'),
  });
}

export function useAuditLogsQuery(limit = 200) {
  return useQuery({
    queryKey: queryKeys.logs.list(limit),
    queryFn: () => fetchJson<ApiDataResponse<AuditLog[]>>(`/api/v1/logs?limit=${limit}`),
  });
}
