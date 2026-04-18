import { apiFetch, apiFetchJson } from "./api";
import type { ClinicVisit, CreateClinicVisitData } from "./types/domain";

type ApiDataResponse<T> = { data: T };

export async function createClinicVisitApi(visitData: CreateClinicVisitData) {
  return apiFetchJson<ApiDataResponse<ClinicVisit>>("/api/v1/clinics/visit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(visitData),
  });
}

export async function updateClinicVisitApi(id: string, visitData: Partial<CreateClinicVisitData>) {
  return apiFetchJson<ApiDataResponse<ClinicVisit>>(`/api/v1/clinics/visit/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(visitData),
  });
}

export async function deleteClinicVisitApi(id: string) {
  const response = await apiFetch(`/api/v1/clinics/visit/${id}`, { method: "DELETE" });
  if (!response.ok) throw new Error("Failed to delete clinic visit");
  return id;
}
