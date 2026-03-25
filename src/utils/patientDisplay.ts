/** Human-readable code for tables — prefers stored code on API rows, then lookup by _id. */
export function resolvePatientCode(
  patientId: string,
  adultPatients: Array<{ _id: string; patientCode?: string }>,
  pediatricPatients: Array<{ _id: string; patientCode?: string }>,
  storedCode?: string | null
): string {
  const c = storedCode?.trim();
  if (c) return c;
  const p = [...adultPatients, ...pediatricPatients].find((x) => x._id === patientId);
  return p?.patientCode ?? "—";
}
