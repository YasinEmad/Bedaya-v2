import React, { useEffect, useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Button } from "@ui/button";
import { Badge } from "@ui/badge";
import { DataTable } from "@ui/data-table";
import AddAdultPatientForm, { type FormData } from "./AddAdultPatientForm";
import { runWithToast } from "../lib/mutationFeedback";
import { useCanEdit } from "../hooks/useCanEdit";
import { mapAdultPatientToFormData } from "./adultPatientFormMapper";
import { 
  UserPlus,
  Users,
  Loader2,
  Trash2,
} from "lucide-react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { queryKeys, useAdultPatientsQuery } from "../lib/queries";
import { apiFetch, apiFetchJson } from "../lib/api";
import type { AdultPatient, ClinicVisit } from "../lib/types/domain";

const CLINIC_TYPE_NAME: Record<string, string> = {
  "internal-medicine": "Internal Medicine",
  "pediatrics-clinic": "Pediatrics",
  "cardiology": "Cardiology",
  "dental": "Dental",
  "orthopedics": "Orthopedics",
  "ophthalmology": "Ophthalmology",
  "obstetrics-gynecology": "Obs & Gynecology",
  "dermatology": "Dermatology",
  "surgery": "Surgery",
  "ent": "ENT",
};

export function AdultsModule() {
  const canEdit = useCanEdit();
  const queryClient = useQueryClient();
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const pageSize = 20;
  const adultPatientsQuery = useAdultPatientsQuery({ page: currentPage, limit: pageSize, search: searchTerm });
  const adultPatients = adultPatientsQuery.data?.data ?? [];
  const patientsTableLoading = adultPatientsQuery.isLoading;
  const patientsTableRefreshing =
    adultPatientsQuery.isFetching && !adultPatientsQuery.isLoading && Boolean(adultPatientsQuery.data);
  const error = adultPatientsQuery.error
    ? (adultPatientsQuery.error as Error).message
    : null;
  const adultPagination = adultPatientsQuery.data?.pagination;

  const uniqueAdultsForClinicQueries = useMemo(() => {
    const seen = new Set<string>();
    return adultPatients.filter((p) => {
      const id = String(p._id ?? '');
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [adultPatients]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  useEffect(() => {
    const totalPages = adultPagination?.pages ?? 0;
    if (totalPages <= 0) return;

    [1, 2].forEach((offset) => {
      const nextPage = currentPage + offset;
      if (nextPage > totalPages) return;
      void queryClient.prefetchQuery({
        queryKey: queryKeys.patients.adults({ page: nextPage, limit: pageSize, search: searchTerm }),
        queryFn: async () => {
          const res = await apiFetch(
            `/api/v1/patients/adults?page=${nextPage}&limit=${pageSize}&search=${encodeURIComponent(searchTerm)}`
          );
          if (!res.ok) throw new Error("Failed to fetch adult patients");
          return res.json();
        },
      });
    });
  }, [currentPage, pageSize, adultPagination?.pages, queryClient, searchTerm]);

  // Build "Clinics Referred To" from real clinic visits.
  // Your embedded DB stores referrals inside clinic visits; `patient.referrals`
  // may be stale/false, so we derive from `/api/v1/clinics/patient/:patientId`.
  const clinicVisitsQueries = useQueries({
    queries: uniqueAdultsForClinicQueries.map((p) => ({
      queryKey: queryKeys.clinics.patient(p._id),
      enabled: !!p._id,
      queryFn: async () => {
        const res = await apiFetch(`/api/v1/clinics/patient/${p._id}`);
        if (!res.ok) throw new Error('Failed to fetch patient clinic visits');
        const json = (await res.json()) as { success: boolean; data: ClinicVisit[]; message?: string };
        if (!json.success) throw new Error(json.message || 'Failed to fetch patient clinic visits');
        return json.data;
      },
    })),
  });

  const clinicsByPatientId = useMemo(() => {
    const map = new Map<string, string[]>();
    uniqueAdultsForClinicQueries.forEach((p, idx) => {
      const visits = (clinicVisitsQueries[idx]?.data ?? []) as ClinicVisit[];
      const types = new Set(visits.map((v) => v.clinicType));
      const names = Array.from(types).map((t) => CLINIC_TYPE_NAME[t] ?? t);
      map.set(p._id, names);
    });
    adultPatients.forEach((p) => {
      if (!map.has(p._id)) map.set(p._id, []);
    });
    return map;
  }, [adultPatients, uniqueAdultsForClinicQueries, clinicVisitsQueries]);

  const [isAddPatientOpen, setIsAddPatientOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const [isMutating, setIsMutating] = useState(false);

  const handleSubmit = async (formData: any) => {
    setIsMutating(true);
    try {
      // Transform form data to match API format
      const apiData = {
        houseNumber: String(formData.houseNumber ?? '').trim(),
        patientCode: String(formData.code ?? '').trim(),
        pov: formData.pov,
        patientName: String(formData.patientName ?? '').trim(),
        sex: (formData.sex === 'M' ? 'male' : 'female') as 'male' | 'female',
        age: parseInt(formData.age) || 0,
        occupation: formData.occupation || undefined,
        mobileNumber: String(formData.mobileNumber ?? '').trim(),
        maritalStatus: formData.maritalStatus ? formData.maritalStatus.toLowerCase() as 'single' | 'married' | 'divorced' | 'widowed' : undefined,
        ifMarriedChildren: formData.ifMarriedChildren ? parseInt(formData.ifMarriedChildren) : undefined,
        ageOfYoungest: formData.ageOfYoungest ? parseInt(formData.ageOfYoungest) : undefined,
        educationLevel: formData.educationLevel || undefined,
        smoking: formData.smoking ? {
          status: (formData.smoking === 'Yes' ? 'yes' : formData.smoking === 'Former' ? 'former' : 'no') as 'yes' | 'former' | 'no',
          rate: formData.smokingRate || undefined,
          type: formData.smokingType || undefined,
          other: formData.smokingOther || undefined,
          cessationDetails: formData.smokingIfYes || undefined,
          cessationYears: formData.smokingDuration ? parseInt(formData.smokingDuration) : undefined,
        } : undefined,
        menstruation: formData.menstruation ? {
          regular: formData.menstruation === 'Regular',
          gravidaNumber: formData.gravidaNumber ? parseInt(formData.gravidaNumber) : undefined,
          abortionNumber: formData.abortionNumber ? parseInt(formData.abortionNumber) : undefined,
        } : undefined,
        contraception: formData.contraception ? {
          using: formData.contraception === 'Yes',
          method: formData.contraceptionMethod || [],
          other: formData.contraceptionOther || undefined,
        } : undefined,
        complaints: formData.complaints || [],
        pastHistory: {
          diabetes: formData.pastHistoryDM,
          hypertension: formData.pastHistoryHTN,
          HCV: formData.pastHistoryHCV,
          RHD: formData.pastHistoryRHD,
          others: formData.pastHistoryOthers || undefined,
        },
        allergies: {
          hasAllergy: formData.allergyYes,
          details: formData.allergySpecify || undefined,
        },
        bloodTransfusion: formData.bloodTransfusion ? {
          received: formData.bloodTransfusion !== 'No',
          duration: formData.bloodTransfusionDuration || undefined,
        } : undefined,
        surgery: {
          ICU: formData.surgicalICU,
          operation: formData.surgicalOperation,
          operationDetails: formData.surgicalOperationDetails || undefined,
        },
        chronicMedications: {
          antiHTN: formData.drugsAntiHTN,
          oralHypoglycemic: formData.drugsOralHypoglycemic,
          antiepileptic: formData.drugsAntiepilep,
          antidiuretic: formData.drugsAntidiuretic,
          others: formData.drugsOther || undefined,
        },
        familyHistory: {
          similar: formData.familySimilar,
          hypertension: formData.familyHTN,
          diabetes: formData.familyDM,
          others: formData.familyOther || undefined,
        },
        vitals: {
          BP: formData.vitalBPSystolic && formData.vitalBPDiastolic 
            ? `${formData.vitalBPSystolic}/${formData.vitalBPDiastolic}` 
            : undefined,
          HR: formData.vitalHR,
          RBS: formData.vitalRBS,
          temperature: formData.vitalTemp,
          SpO2: formData.vitalSpo2,
        },
        physicalExam: {
          cyanosis: {
            peripheral: formData.cyanosisPeripheral,
            central: formData.cyanosisCentral,
          },
          jaundice: formData.jaundice,
          pallor: formData.pallor,
        },
        anthropometry: {
          weight: formData.weight ? parseFloat(formData.weight) : undefined,
          height: formData.height ? parseFloat(formData.height) : undefined,
          BMI: formData.bmi ? parseFloat(formData.bmi) : undefined,
        },
        diabetesScreening: (formData.diabetesKnown ? 'known' : formData.diabetesUnknown ? 'unknown' : 'none') as 'known' | 'unknown' | 'none',
        referrals: {
          internalMedicine: formData.referralIM,
          cardiology: formData.referralCardio,
          surgery: formData.referralSurgery,
          ophthalmology: formData.referralOphth,
          obstetricGynecology: formData.referralObsGyn,
          ENT: formData.referralENT,
          dermatology: formData.referralDerma,
          orthopedics: formData.referralOrtho,
          dental: formData.referralDental,
          goHome: formData.referralGoHome,
        },
      };

      if (selectedPatient) {
        await runWithToast(
          () => apiFetchJson(`/api/v1/patients/adults/${selectedPatient.patientCode}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(apiData),
          }),
          {
            loading: "Updating patient...",
            success: `Patient ${formData.patientName} updated`,
            error: (e) => (e instanceof Error ? e.message : "Failed to update patient"),
          },
        );
      } else {
        await runWithToast(() => apiFetchJson("/api/v1/patients/adults", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(apiData),
        }), {
          loading: "Creating patient...",
          success: `Patient ${formData.patientName} added`,
          error: (e) => (e instanceof Error ? e.message : "Failed to create patient"),
        });
      }
      
      setIsAddPatientOpen(false);
      setSelectedPatient(null);
      
      // Revalidate list (other tabs/users will be updated via Socket.IO)
      void queryClient.invalidateQueries({
        queryKey: queryKeys.patients.all,
        exact: false,
      });
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleRowClick = (patient: any) => {
    setSelectedPatient(patient);
    setIsAddPatientOpen(true);
  };

  const handleDeletePatient = async (patient: { patientCode: string; patientName?: string }) => {
    if (!canEdit) return;
    if (!confirm(`Permanently delete patient ${patient.patientName ?? patient.patientCode}?`)) return;
    setIsMutating(true);
    try {
      await runWithToast(
        async () => {
          const response = await apiFetch(`/api/v1/patients/adults/${patient.patientCode}`, { method: "DELETE" });
          if (!response.ok) throw new Error("Failed to delete patient");
          return response.json();
        },
        {
          loading: "Deleting patient...",
          success: "Patient deleted",
          error: (e) => (e instanceof Error ? e.message : "Failed to delete patient"),
        },
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.patients.all,
        exact: false,
      });
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleOpenChange = (isOpen: boolean) => {
    setIsAddPatientOpen(isOpen);
    if (!isOpen) {
      setSelectedPatient(null);
    }
  };

  const editFormInitialData = useMemo((): Partial<FormData> | undefined => {
    if (!selectedPatient) return undefined;
    return mapAdultPatientToFormData(selectedPatient as AdultPatient) as Partial<FormData>;
  }, [selectedPatient]);

  // Transform patient data for the table
  const getReferredClinics = (referrals: any) => {
    const clinicMap: Record<string, string> = {
      internalMedicine: 'Internal Medicine',
      cardiology: 'Cardiology',
      surgery: 'Surgery',
      ophthalmology: 'Ophthalmology',
      obstetricGynecology: 'Obs & Gynecology',
      ENT: 'ENT',
      dermatology: 'Dermatology',
      orthopedics: 'Orthopedics',
      dental: 'Dental',
      goHome: 'Go Home',
    };

    return Object.entries(referrals)
      .filter(([_, value]) => value === true)
      .map(([key]) => clinicMap[key] || key);
  };

  const transformPatientData = (patients: any[]) => {
    return patients.map((patient) => {
      const refClinics = getReferredClinics(patient.referrals || {});
      const visitClinics = clinicsByPatientId.get(patient._id) ?? [];
      return {
        patientCode: patient.patientCode,
        name: patient.patientName,
        clinics: Array.from(new Set([...visitClinics, ...refClinics])),
        _id: patient._id,
        ...patient,
      };
    });
  };

  const transformedPatients = transformPatientData(adultPatients);

  const patientColumns = [
    {
      key: 'patientCode',
      header: 'Patient code',
      width: 'w-56',
      render: (value: string) => (
        <span className="font-mono text-sm font-medium whitespace-nowrap">{value}</span>
      )
    },
    {
      key: 'name',
      header: 'Name',
      width: 'w-48',
      render: (value: string) => (
        <span className="font-medium text-sm text-bedaya-dark-gray">{value}</span>
      )
    },
    {
      key: 'createdAt',
      header: 'Created At',
      width: 'w-52',
      render: (value: string) => (
        <span className="text-xs text-slate-600">
          {value ? new Date(value).toLocaleString() : "—"}
        </span>
      )
    },
    {
      key: 'clinics',
      header: 'Clinics Referred To',
      width: 'flex-1',
      sortable: false,
      render: (clinics: string[]) => (
        <div className="flex flex-wrap gap-1.5">
          {clinics.map((clinic, index) => (
            <Badge 
              key={index}
              variant="outline"
              className="text-xs bg-bedaya-light-gray text-bedaya-dark-gray border-0"
            >
              {clinic}
            </Badge>
          ))}
        </div>
      )
    },
    ...(canEdit
      ? [
          {
            key: 'actions',
            header: 'Remove',
            sortable: false,
            width: 'w-24',
            render: (value: unknown, row: { patientCode: string; patientName?: string }) => {
              void value;
              return (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  disabled={isMutating}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDeletePatient({ patientCode: row.patientCode, patientName: row.patientName });
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              );
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header with Controls */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Adult Patient Management</h1>
          <p className="text-slate-500 mt-1">Monitor and manage all adult patients in the convoy</p>
        </div>
        {canEdit && (
          <Button 
            onClick={() => {
              setSelectedPatient(null);
              setIsAddPatientOpen(true);
            }}
            disabled={isMutating}
            className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200"
          >
            <UserPlus className="w-4 h-4 mr-2" />
            New Patient
          </Button>
        )}
      </div>

      {/* Form Drawer */}
      <AddAdultPatientForm 
        open={isAddPatientOpen}
        onOpenChange={handleOpenChange}
        onSubmit={handleSubmit}
        initialData={editFormInitialData}
        isSubmitting={isMutating}
      />

      {/* Stats Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-slate-500">Total Patients</p>
               <p className="text-3xl font-bold text-slate-900 mt-1">
                 {patientsTableLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : adultPagination?.total ?? 0}
               </p>
             </div>
             <div className="p-3 bg-green-50 rounded-xl">
               <Users className="w-6 h-6 text-green-600" />
             </div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-slate-500">Active Patients</p>
               <p className="text-3xl font-bold text-slate-900 mt-1">
                 {patientsTableLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : adultPatients.filter(p => !p.referrals?.goHome).length}
               </p>
             </div>
             <div className="p-3 bg-blue-50 rounded-xl">
               <Users className="w-6 h-6 text-blue-600" />
             </div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-slate-500">Referred to Clinics</p>
               <p className="text-3xl font-bold text-slate-900 mt-1">
                 {patientsTableLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : adultPatients.filter(p => Object.values(p.referrals || {}).some(v => v)).length}
               </p>
             </div>
             <div className="p-3 bg-orange-50 rounded-xl">
               <Users className="w-6 h-6 text-orange-600" />
             </div>
          </CardContent>
        </Card>
      </div>

      {/* Error Display */}
      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4">
            <p className="text-red-800 text-sm">Error loading patients: {error}</p>
          </CardContent>
        </Card>
      )}

      {/* Patient Database */}
      <Card className="border-slate-100 shadow-sm bg-white">
        <CardHeader className="border-b border-slate-100 px-6 py-4">
          <CardTitle className="text-lg font-bold text-slate-900">All Patients Database</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable 
            data={transformedPatients} 
            columns={patientColumns}
            pageSize={pageSize}
            tableLayout="auto"
            manualPagination
            currentPage={currentPage}
            totalPages={adultPagination?.pages || 1}
            totalItems={adultPagination?.total || transformedPatients.length}
            onPageChange={setCurrentPage}
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            isLoading={patientsTableLoading}
            isRefreshing={patientsTableRefreshing}
            onRowClick={canEdit ? handleRowClick : undefined}
          />
        </CardContent>
      </Card>
    </div>
  );
}
