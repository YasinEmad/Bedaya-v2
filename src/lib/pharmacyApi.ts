import { apiFetch, apiFetchJson } from "./api";
import type {
  ApiPagination,
  CreateKindData,
  CreateMedicineData,
  DispensingRecord,
  Kind,
  Medicine,
} from "./types/domain";

type ApiDataResponse<T> = { data: T };
type ApiListResponse<T> = { data: T[]; pagination?: ApiPagination };

export type MedicinesListResult = { data: Medicine[]; pagination?: ApiPagination };

export function normalizeMedicinesPayload(payload: unknown): MedicinesListResult {
  const asRecord = payload as Record<string, unknown>;
  if (Array.isArray(asRecord?.data)) {
    return {
      data: asRecord.data as Medicine[],
      pagination: asRecord.pagination as ApiPagination | undefined,
    };
  }
  const nested = asRecord?.data as Record<string, unknown> | undefined;
  if (nested && Array.isArray(nested.data)) {
    return {
      data: nested.data as Medicine[],
      pagination: nested.pagination as ApiPagination | undefined,
    };
  }
  return { data: [] };
}

export async function fetchMedicinesList(params: {
  search?: string;
  page?: number;
  limit?: number;
}): Promise<MedicinesListResult> {
  const sp = new URLSearchParams();
  sp.set("search", params.search ?? "");
  if (typeof params.page === "number") sp.set("page", String(params.page));
  if (typeof params.limit === "number") sp.set("limit", String(params.limit));
  const response = await apiFetch(`/api/v1/pharmacy/medicines?${sp}`);
  if (!response.ok) throw new Error("Failed to fetch medicines");
  const raw = await response.json();
  return normalizeMedicinesPayload(raw);
}

export async function createMedicineByNameApi(payload: { name: string }) {
  return apiFetchJson<ApiDataResponse<Medicine>>("/api/v1/pharmacy/medicines/by-name", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function addMedicineApi(medicineData: CreateMedicineData) {
  return apiFetchJson<ApiDataResponse<Medicine>>("/api/v1/pharmacy/medicines", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(medicineData),
  });
}

export async function addKindApi(medicineId: string, kindData: CreateKindData) {
  return apiFetchJson<ApiDataResponse<Kind>>(`/api/v1/pharmacy/medicines/${medicineId}/kinds`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(kindData),
  });
}

export async function updateKindStockApi(kindId: string, quantity: number) {
  return apiFetchJson<ApiDataResponse<Kind>>(`/api/v1/pharmacy/kinds/${kindId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity }),
  });
}

export type CreateStockMovementData = {
  kindId: string;
  medicineId?: string;
  direction: "IN" | "ADJUSTMENT";
  quantity: number;
  reason: string;
  referenceType?: string;
  referenceId?: string;
};

export async function createStockMovementApi(movement: CreateStockMovementData) {
  return apiFetchJson<ApiDataResponse<{ movement: unknown; kind: Kind }>>(
    "/api/v1/pharmacy/stock/movements",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(movement),
    },
  );
}

export async function updateKindApi(kindId: string, kindData: Partial<CreateKindData>) {
  return apiFetchJson<ApiDataResponse<Kind>>(`/api/v1/pharmacy/kinds/${kindId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(kindData),
  });
}

export async function deleteKindApi(kindId: string) {
  const response = await apiFetch(`/api/v1/pharmacy/kinds/${kindId}`, { method: "DELETE" });
  if (!response.ok) throw new Error("Failed to delete kind");
  return kindId;
}

export type DispenseMedicineLine = {
  kindId: string;
  quantity: number;
  notes?: string;
  remainingQuantityParts?: Array<{ dispenseTier: string; tierAmount: number }>;
};

export type DispenseMedicineData = {
  patientId: string;
  patientName: string;
  patientCode?: string;
  lines: DispenseMedicineLine[];
};

export async function dispenseMedicineApi(dispensingData: DispenseMedicineData) {
  return apiFetchJson<ApiDataResponse<DispensingRecord[]>>("/api/v1/pharmacy/dispensing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dispensingData),
  });
}

export async function updateDispensingApi(
  dispensingId: string,
  quantity: number,
  notes?: string,
  remainingQuantityParts?: Array<{ dispenseTier: string; tierAmount: number }>,
) {
  const body: Record<string, unknown> = { quantity, notes };
  if (remainingQuantityParts !== undefined) {
    body.remainingQuantityParts = remainingQuantityParts;
  }
  return apiFetchJson<ApiDataResponse<DispensingRecord>>(`/api/v1/pharmacy/dispensing/${dispensingId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function deleteDispensingApi(dispensingId: string) {
  const response = await apiFetch(`/api/v1/pharmacy/dispensing/${dispensingId}`, {
    method: "DELETE",
  });
  if (!response.ok) throw new Error("Failed to delete dispensing");
  return { dispensingId };
}

export async function deleteMedicineApi(id: string) {
  const response = await apiFetch(`/api/v1/pharmacy/medicines/${id}`, { method: "DELETE" });
  if (!response.ok) throw new Error("Failed to delete medicine");
  return id;
}

export async function fetchDispensingHistoryApi(params: {
  page?: number;
  limit?: number;
  search?: string;
}) {
  const page = params.page ?? 1;
  const limit = params.limit ?? 10;
  const search = params.search ?? "";
  return apiFetchJson<ApiListResponse<DispensingRecord>>(
    `/api/v1/pharmacy/dispensing/history?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`,
  );
}
