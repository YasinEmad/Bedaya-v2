import { apiFetchJson } from "./api";
import type { ClinicType } from "./types/domain";

export async function fetchClinicDiagnosesApi(clinicType: ClinicType) {
  return apiFetchJson<{ data: string[] }>(`/api/v1/common/clinic-catalog/${clinicType}/diagnoses`);
}

export async function saveClinicDiagnosisApi(clinicType: ClinicType, value: string) {
  return apiFetchJson<{ data: string }>(`/api/v1/common/clinic-catalog/${clinicType}/diagnoses`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value }),
  });
}

export async function deleteClinicDiagnosisApi(clinicType: ClinicType, value: string) {
  return apiFetchJson(`/api/v1/common/clinic-catalog/${clinicType}/diagnoses`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value }),
  });
}
