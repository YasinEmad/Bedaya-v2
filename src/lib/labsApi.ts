import { apiFetch, apiFetchJson } from "./api";
import type { CreateLabTestData, LabTest } from "./types/domain";

type ApiDataResponse<T> = { data: T };

export async function createLabTestApi(testData: CreateLabTestData) {
  return apiFetchJson<ApiDataResponse<LabTest>>("/api/v1/labs/tests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(testData),
  });
}

export async function updateLabTestApi(id: string, testData: Partial<CreateLabTestData>) {
  return apiFetchJson<ApiDataResponse<LabTest>>(`/api/v1/labs/test/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(testData),
  });
}

export async function deleteLabTestApi(id: string) {
  const response = await apiFetch(`/api/v1/labs/test/${id}`, { method: "DELETE" });
  if (!response.ok) throw new Error("Failed to delete lab test");
  return id;
}
