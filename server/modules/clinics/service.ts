import sequelize from '../../db/sequelize.js';
import { attachResolvedPatientName } from '../../patientJoin.js';
import { AdultPatient, ClinicVisit, PediatricPatient } from './model.js';

export async function buildClinicStatistics() {
  const visits = await ClinicVisit.findAll();
  const visitsByClinic: Record<string, number> = {};
  const dxMap = new Map<string, number>();
  const monthMap = new Map<string, number>();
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
  }
  const monthlyVisits = [...monthMap.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, count]) => ({ month, count }));
  const topDiagnoses = [...dxMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([diagnosis, count]) => ({ diagnosis, count }));
  return {
    totalVisits: visits.length,
    visitsByClinic,
    monthlyVisits,
    averageWaitTime: 0,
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

export async function listReferredPatientsWithoutVisits(clinicType: string, existingPatientIds: Set<string>) {
  const referralKey = getClinicReferralKey(clinicType);
  if (!referralKey) return [];

  const referredAdults = await AdultPatient.findAll({
    where: sequelize.where(sequelize.literal(`data -> 'referrals' ->> '${referralKey}'`), 'true'),
  });
  const referredPediatrics = await PediatricPatient.findAll({
    where: sequelize.where(sequelize.literal(`data -> 'referrals' ->> '${referralKey}'`), 'true'),
  });

  const referredPatients = [
    ...referredAdults.map((p) => ({
      ...(p.data as Record<string, unknown>),
      _id: p._id,
      patientCode: p.patientCode,
      patientName: p.patientName,
    })),
    ...referredPediatrics.map((p) => ({
      ...(p.data as Record<string, unknown>),
      _id: p._id,
      patientCode: p.patientCode,
      patientName: p.patientName,
    })),
  ].filter((p) => !existingPatientIds.has(String(p._id)));

  return referredPatients.map((p) => {
    const row = p as Record<string, unknown>;
    return {
      _id: `referred-${p._id}`,
      patientId: p._id,
      patientCode: p.patientCode,
      patientName: p.patientName,
      clinicType,
      status: 'referred',
      diagnosis: [],
      treatment: [],
      doctorName: '—',
      visitDate: null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });
}
