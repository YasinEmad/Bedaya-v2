import { attachResolvedPatientName } from '../../patientJoin.js';
import { AdultPatient } from '../../models/AdultPatient.js';
import { PediatricPatient } from '../../models/PediatricPatient.js';
import { ClinicVisit } from './model.js';

export async function buildClinicStatistics() {
  const visits = await ClinicVisit.findAll();
  const adultPatients = await AdultPatient.findAll();
  const pediatricPatients = await PediatricPatient.findAll();
  const patientById = new Map<string, Record<string, unknown>>();
  for (const row of adultPatients) {
    patientById.set(String(row._id), (row.data as Record<string, unknown>) ?? {});
  }
  for (const row of pediatricPatients) {
    patientById.set(String(row._id), (row.data as Record<string, unknown>) ?? {});
  }
  const visitsByClinic: Record<string, number> = {};
  const dxMap = new Map<string, number>();
  const monthMap = new Map<string, number>();
  const latestVisitByPatientClinic = new Map<string, { clinicType: string; patientId: string; visitMs: number }>();
  const waitSumByClinic = new Map<string, number>();
  const waitCountByClinic = new Map<string, number>();
  let globalWaitSum = 0;
  let globalWaitCount = 0;

  for (const v of visits) {
    const doc = v.data as Record<string, unknown>;
    const ct = String(doc.clinicType || 'unknown');
    visitsByClinic[ct] = (visitsByClinic[ct] || 0) + 1;
    const at = String(doc.visitDate || doc.createdAt || '');
    const month = at.slice(0, 7);
    if (month) monthMap.set(month, (monthMap.get(month) || 0) + 1);
    const diagnoses = Array.isArray(doc.diagnosis) ? doc.diagnosis : [];
    for (const d of diagnoses) {
      const key = String(d);
      dxMap.set(key, (dxMap.get(key) || 0) + 1);
    }

    const patientId = String(doc.patientId || '').trim();
    const visitAtRaw = String(doc.visitDate || doc.createdAt || '').trim();
    if (!patientId || !visitAtRaw) continue;
    const visitMs = new Date(visitAtRaw).getTime();
    if (Number.isNaN(visitMs)) continue;
    const key = `${ct}::${patientId}`;
    const prev = latestVisitByPatientClinic.get(key);
    if (!prev || visitMs > prev.visitMs) {
      latestVisitByPatientClinic.set(key, { clinicType: ct, patientId, visitMs });
    }
  }

  for (const pair of latestVisitByPatientClinic.values()) {
    const referralKey = getClinicReferralKey(pair.clinicType);
    if (!referralKey) continue;
    const patientData = patientById.get(pair.patientId);
    if (!patientData) continue;
    const referralTimestamps =
      (patientData.referralTimestamps as Record<string, unknown> | undefined) ?? {};
    const referralAtRaw = String(referralTimestamps[referralKey] ?? '').trim();
    if (!referralAtRaw) continue;
    const referralMs = new Date(referralAtRaw).getTime();
    if (Number.isNaN(referralMs)) continue;
    // Ignore invalid or same-moment pairs so UI shows "—" instead of misleading 0s.
    if (pair.visitMs <= referralMs) continue;

    const waitSeconds = Math.round((pair.visitMs - referralMs) / 1000);
    waitSumByClinic.set(pair.clinicType, (waitSumByClinic.get(pair.clinicType) ?? 0) + waitSeconds);
    waitCountByClinic.set(pair.clinicType, (waitCountByClinic.get(pair.clinicType) ?? 0) + 1);
    globalWaitSum += waitSeconds;
    globalWaitCount += 1;
  }
  const monthlyVisits = [...monthMap.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, count]) => ({ month, count }));
  const topDiagnoses = [...dxMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([diagnosis, count]) => ({ diagnosis, count }));

  const averageWaitByClinic: Record<string, number> = {};
  for (const [clinicType, sum] of waitSumByClinic.entries()) {
    const count = waitCountByClinic.get(clinicType) ?? 0;
    if (count <= 0) continue;
    averageWaitByClinic[clinicType] = Math.max(0, Math.round(sum / count));
  }
  return {
    totalVisits: visits.length,
    visitsByClinic,
    monthlyVisits,
    averageWaitTime: globalWaitCount > 0 ? Math.max(0, Math.round(globalWaitSum / globalWaitCount)) : 0,
    averageWaitByClinic,
    completionRate: visits.length ? 1 : 0,
    topDiagnoses,
  };
}

export function getClinicReferralKey(clinicType: string): string | null {
  const mapping: Record<string, string> = {
    'internal-medicine': 'internalMedicine',
    cardiology: 'cardiology',
    surgery: 'surgery',
    ophthalmology: 'ophthalmology',
    'obstetrics-gynecology': 'obstetricGynecology',
    dermatology: 'dermatology',
    orthopedics: 'orthopedics',
    dental: 'dental',
    ent: 'ENT',
    'pediatrics-clinic': 'pediatrics',
  };
  return mapping[clinicType] || null;
}

export async function attachClinicPatientNames(docs: Array<Record<string, unknown>>) {
  return attachResolvedPatientName(docs, (v) => String(v.patientId));
}
