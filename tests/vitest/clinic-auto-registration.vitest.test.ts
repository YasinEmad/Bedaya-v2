import { describe, it, expect, beforeEach } from 'vitest';

// Mock database types
interface AdultPatient {
  _id: string;
  patientCode: string;
  patientName: string;
  referralIM?: boolean;
  referralCardio?: boolean;
  referralSurgery?: boolean;
  referralOphth?: boolean;
  referralObsGyn?: boolean;
  referralENT?: boolean;
  referralDerma?: boolean;
  referralOrtho?: boolean;
  referralDental?: boolean;
  updatedAt?: string;
}

interface PediatricPatient {
  _id: string;
  patientCode: string;
  patientName: string;
  referralCardio?: boolean;
  referralSurgery?: boolean;
  referralOphthalmology?: boolean;
  referralENT?: boolean;
  referralDerma?: boolean;
  referralOrtho?: boolean;
  referralDental?: boolean;
  referralGyn?: boolean;
  updatedAt?: string;
}

// Helper function to map clinic types to referral field names
function getClinicReferralField(clinicType: string, isAdult: boolean): string | null {
  if (isAdult) {
    const adultMapping: Record<string, string> = {
      'internal-medicine': 'referralIM',
      'cardiology': 'referralCardio',
      'surgery': 'referralSurgery',
      'ophthalmology': 'referralOphth',
      'obstetrics-gynecology': 'referralObsGyn',
      'ent': 'referralENT',
      'dermatology': 'referralDerma',
      'orthopedics': 'referralOrtho',
      'dental': 'referralDental',
    };
    return adultMapping[clinicType] || null;
  } else {
    const pediatricMapping: Record<string, string> = {
      'cardiology': 'referralCardio',
      'surgery': 'referralSurgery',
      'ophthalmology': 'referralOphthalmology',
      'ent': 'referralENT',
      'dermatology': 'referralDerma',
      'orthopedics': 'referralOrtho',
      'dental': 'referralDental',
      'obstetrics-gynecology': 'referralGyn',
    };
    return pediatricMapping[clinicType] || null;
  }
}

describe('Clinic Auto-Registration', () => {
  let mockAdultPatients: AdultPatient[];
  let mockPediatricPatients: PediatricPatient[];

  beforeEach(() => {
    mockAdultPatients = [
      {
        _id: 'adult-1',
        patientCode: 'ADULT-001',
        patientName: 'Test Adult Patient',
        referralIM: false,
        referralCardio: false,
        referralSurgery: false,
      },
    ];

    mockPediatricPatients = [
      {
        _id: 'pedi-1',
        patientCode: 'PEDI-001',
        patientName: 'Test Pediatric Patient',
        referralCardio: false,
        referralSurgery: false,
        referralOphthalmology: false,
      },
    ];
  });

  it('should auto-register adult patient in internal-medicine clinic', () => {
    const patientId = 'adult-1';
    const clinicType = 'internal-medicine';
    const isAdult = true;
    const ts = new Date().toISOString();

    const referralField = getClinicReferralField(clinicType, isAdult);
    expect(referralField).toBe('referralIM');

    // Simulate auto-registration
    if (referralField) {
      const patient = mockAdultPatients.find(p => p._id === patientId);
      if (patient) {
        (patient as Record<string, unknown>)[referralField] = true;
        patient.updatedAt = ts;
      }
    }

    const updatedPatient = mockAdultPatients.find(p => p._id === patientId);
    expect(updatedPatient?.referralIM).toBe(true);
    expect(updatedPatient?.updatedAt).toBe(ts);
  });

  it('should auto-register adult patient in cardiology clinic', () => {
    const patientId = 'adult-1';
    const clinicType = 'cardiology';
    const isAdult = true;

    const referralField = getClinicReferralField(clinicType, isAdult);
    expect(referralField).toBe('referralCardio');

    if (referralField) {
      const patient = mockAdultPatients.find(p => p._id === patientId);
      if (patient) {
        (patient as Record<string, unknown>)[referralField] = true;
      }
    }

    const updatedPatient = mockAdultPatients.find(p => p._id === patientId);
    expect(updatedPatient?.referralCardio).toBe(true);
  });

  it('should auto-register pediatric patient in surgery clinic', () => {
    const patientId = 'pedi-1';
    const clinicType = 'surgery';
    const isAdult = false;

    const referralField = getClinicReferralField(clinicType, isAdult);
    expect(referralField).toBe('referralSurgery');

    if (referralField) {
      const patient = mockPediatricPatients.find(p => p._id === patientId);
      if (patient) {
        (patient as Record<string, unknown>)[referralField] = true;
      }
    }

    const updatedPatient = mockPediatricPatients.find(p => p._id === patientId);
    expect(updatedPatient?.referralSurgery).toBe(true);
  });

  it('should auto-register pediatric patient in ophthalmology clinic', () => {
    const patientId = 'pedi-1';
    const clinicType = 'ophthalmology';
    const isAdult = false;

    const referralField = getClinicReferralField(clinicType, isAdult);
    expect(referralField).toBe('referralOphthalmology');

    if (referralField) {
      const patient = mockPediatricPatients.find(p => p._id === patientId);
      if (patient) {
        (patient as Record<string, unknown>)[referralField] = true;
      }
    }

    const updatedPatient = mockPediatricPatients.find(p => p._id === patientId);
    expect(updatedPatient?.referralOphthalmology).toBe(true);
  });

  it('should handle all adult clinic types correctly', () => {
    const adultClinicTypes = [
      'internal-medicine',
      'cardiology',
      'surgery',
      'ophthalmology',
      'obstetrics-gynecology',
      'ent',
      'dermatology',
      'orthopedics',
      'dental',
    ];

    const expectedFields = [
      'referralIM',
      'referralCardio',
      'referralSurgery',
      'referralOphth',
      'referralObsGyn',
      'referralENT',
      'referralDerma',
      'referralOrtho',
      'referralDental',
    ];

    adultClinicTypes.forEach((clinic, index) => {
      const field = getClinicReferralField(clinic, true);
      expect(field).toBe(expectedFields[index]);
    });
  });

  it('should handle all pediatric clinic types correctly', () => {
    const pediatricClinicTypes = [
      'cardiology',
      'surgery',
      'ophthalmology',
      'ent',
      'dermatology',
      'orthopedics',
      'dental',
      'obstetrics-gynecology',
    ];

    const expectedFields = [
      'referralCardio',
      'referralSurgery',
      'referralOphthalmology',
      'referralENT',
      'referralDerma',
      'referralOrtho',
      'referralDental',
      'referralGyn',
    ];

    pediatricClinicTypes.forEach((clinic, index) => {
      const field = getClinicReferralField(clinic, false);
      expect(field).toBe(expectedFields[index]);
    });
  });

  it('should return null for unknown clinic types', () => {
    const unknownClinic = 'unknown-clinic';
    
    const adultField = getClinicReferralField(unknownClinic, true);
    expect(adultField).toBeNull();

    const pediatricField = getClinicReferralField(unknownClinic, false);
    expect(pediatricField).toBeNull();
  });
});
