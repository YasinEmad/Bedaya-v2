import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Button } from "@ui/button";
import { Badge } from "@ui/badge";
import { DataTable } from "@ui/data-table";
import { AddPediatricPatientForm } from "./AddPediatricPatientForm";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import { queryKeys, usePediatricPatientsQuery } from "../lib/queries";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiFetchJson } from "../lib/api";
import {
  UserPlus,
  Baby,
  Stethoscope,
  Clock,
  Loader2,
  Trash2,
} from "lucide-react";

export function PediatricsModule() {
  const canEdit = useCanEdit();
  const queryClient = useQueryClient();
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const pageSize = 20;
  const pediatricPatientsQuery = usePediatricPatientsQuery({ page: currentPage, limit: pageSize, search: searchTerm });
  const pediatricPatients = pediatricPatientsQuery.data?.data ?? [];
  const pediatricPagination = pediatricPatientsQuery.data?.pagination;
  const patientsTableLoading = pediatricPatientsQuery.isLoading;
  const patientsTableRefreshing =
    pediatricPatientsQuery.isFetching && !pediatricPatientsQuery.isLoading && Boolean(pediatricPatientsQuery.data);
  const error = pediatricPatientsQuery.error ? (pediatricPatientsQuery.error as Error).message : null;
  const [isAddPatientOpen, setIsAddPatientOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<any | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  useEffect(() => {
    const totalPages = pediatricPagination?.pages ?? 0;
    if (totalPages <= 0) return;

    [1, 2].forEach((offset) => {
      const nextPage = currentPage + offset;
      if (nextPage > totalPages) return;
      void queryClient.prefetchQuery({
        queryKey: queryKeys.patients.pediatrics({ page: nextPage, limit: pageSize, search: searchTerm }),
        queryFn: async () => {
          const res = await apiFetch(
            `/api/v1/patients/pediatrics?page=${nextPage}&limit=${pageSize}&search=${encodeURIComponent(searchTerm)}`
          );
          if (!res.ok) throw new Error("Failed to fetch pediatric patients");
          return res.json();
        },
      });
    });
  }, [currentPage, pageSize, pediatricPagination?.pages, queryClient, searchTerm]);

  const handleSubmit = async (formData: any) => {
    setIsMutating(true);
    try {
      const apiData = {
        // Header
        houseNumber: formData.houseNumber,
        patientCode: formData.code,
        pov: formData.pov,
        pharmacy: formData.pharmacy,
        
        // Patient Info
        patientName: formData.patientName,
        sex: formData.sex === 'M' ? 'male' : 'female',
        signature: formData.signature,
        age: parseInt(formData.age) || 0,
        fatherOccupation: formData.fatherOccupation,
        mobileNumber: formData.mobileNumber,
        
        // Education
        fatherEducation: formData.fatherEducation,
        motherEducation: formData.motherEducation,
        
        // Birth Info
        orderOfBirth: formData.orderOfBirth,
        birthTerm: formData.birthTerm,
        pretermWeeks: formData.pretermWeeks,
        birthMode: formData.birthMode,
        csWhy: formData.csWhy,
        consanguinity: formData.consanguinity,
        nicuAdmission: formData.nicuAdmission,
        nicuAdmissionReason: formData.nicuAdmissionReason,
        
        // Complaints
        complaints: formData.complaints || [],
        
        // Family History
        familyDM: formData.familyDM,
        familyHTN: formData.familyHTN,
        familySimilarCondition: formData.familySimilarCondition,
        familySimilarConditionDetails: formData.familySimilarConditionDetails,
        familyGeneticDisease: formData.familyGeneticDisease,
        familyGeneticDiseaseDetails: formData.familyGeneticDiseaseDetails,
        
        // Past History
        pastMedical: formData.pastMedical,
        pastMedicalDetails: formData.pastMedicalDetails,
        pastAllergy: formData.pastAllergy,
        pastAllergyDetails: formData.pastAllergyDetails,
        pastICU: formData.pastICU,
        pastSurgical: formData.pastSurgical,
        pastSurgicalDetails: formData.pastSurgicalDetails,
        pastBloodTransfusion: formData.pastBloodTransfusion,
        
        // Immunization
        immunization: formData.immunization,
        
        // Dietary History
        dietaryHistory: formData.dietic,
        
        // Developmental History
        devGrossMotor: formData.devGrossMotor,
        devFineMotor: formData.devFineMotor,
        devLanguage: formData.devLanguage,
        devSocial: formData.devSocial,
        devSphincters: formData.devSphincters,
        
        // Antenatal History
        antenatalSTORCH: formData.antenatalSTORCH,
        antenatalDisease: formData.antenatalDisease,
        antenatalDiseaseDetails: formData.antenatalDiseaseDetails,
        antenatalIrradiation: formData.antenatalIrradiation,
        antenatalTeratogenicDrugs: formData.antenatalTeratogenicDrugs,
        antenatalTeratogenicDrugsDetails: formData.antenatalTeratogenicDrugsDetails,
        antenatalHospitalization: formData.antenatalHospitalization,
        
        // Natal History
        prematureRupture: formData.prematureRupture,
        prolongedDelivery: formData.prolongedDelivery,
        birthPlace: formData.birthPlace,
        
        // Neonatal History
        neonatalNICU: formData.neonatalNICU,
        neonatalNICUReason: formData.neonatalNICUReason,
        neonatalCyanosis: formData.neonatalCyanosis,
        neonatalJaundice: formData.neonatalJaundice,
        neonatalPallor: formData.neonatalPallor,
        neonatalConvulsions: formData.neonatalConvulsions,
        
        // Vital Data
        vitals: {
          HR: formData.vitalHR ? parseInt(formData.vitalHR) : undefined,
          RR: formData.vitalRR ? parseInt(formData.vitalRR) : undefined,
          BP: formData.vitalBP || undefined,
          temperature: formData.vitalTemp ? parseFloat(formData.vitalTemp) : undefined,
          CRT: formData.vitalCRT ? parseInt(formData.vitalCRT) : undefined,
          RBS: formData.vitalRBS ? parseInt(formData.vitalRBS) : undefined,
          Hb: formData.vitalHb ? parseFloat(formData.vitalHb) : undefined,
        },
        
        // Screening
        spo2: formData.spo2 ? parseInt(formData.spo2) : undefined,
        ricketsScreeningResult: formData.ricketsScreeningResult,
        parasitesScreeningResult: formData.parasitesScreeningResult,
        
        // Complexions
        pallor: formData.pallor,
        jaundice: formData.jaundice,
        cyanosisCentral: formData.cyanosisCentral,
        cyanosisPeripheral: formData.cyanosisPeripheral,
        
        // Anthropometry
        anthropometry: {
          weight: formData.weight ? parseFloat(formData.weight) : undefined,
          height: formData.height ? parseFloat(formData.height) : undefined,
          ofc: formData.ofc ? parseFloat(formData.ofc) : undefined,
          weightForAge: formData.weightForAge,
          heightForAge: formData.heightForAge,
          weightForHeight: formData.weightForHeight,
          deformity: formData.deformity,
          deformityDetails: formData.deformityDetails || undefined,
        },
        
        // Local Examination
        cardiacExamination: formData.cardiacExamination,
        chestExamination: formData.chestExamination,
        abdominalExamination: formData.abdominalExamination,
        tonsilsExamination: formData.tonsilsExamination,
        generalExamination: formData.generalExamination,
        
        // Referrals
        referrals: {
          ENT: formData.referralENT || false,
          cardiology: formData.referralCardio || false,
          ophthalmology: formData.referralOphthalmology || false,
          dermatology: formData.referralDerma || false,
          dental: formData.referralDental || false,
          surgery: formData.referralSurgery || false,
          obstetricGynecology: formData.referralGyn || false,
          pharmacy: formData.referralPharmacy || false,
          goHome: formData.referralGoHome || false,
          other: formData.referralOther || false,
          pediatrics: true,
        },
      };

      if (selectedPatient) {
        await runWithToast(
          () =>
            apiFetchJson(`/api/v1/patients/pediatrics/${selectedPatient._id}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(apiData),
            }),
          {
            loading: "Updating pediatric patient...",
            success: `Patient ${formData.patientName} updated`,
            error: "Failed to update pediatric patient",
          },
        );
      } else {
        await runWithToast(
          () =>
            apiFetchJson("/api/v1/patients/pediatrics", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(apiData),
            }),
          {
            loading: "Creating pediatric patient...",
            success: `Patient ${formData.patientName} added`,
            error: "Failed to save pediatric patient",
          },
        );
      }
      
      setIsAddPatientOpen(false);
      setSelectedPatient(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.patients.all, exact: false });
    } catch {
      // toast handled by helper
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeletePatient = async (row: { _id: string; patientCode: string; name: string }) => {
    if (!canEdit) return;
    if (!confirm(`Permanently delete patient ${row.name}?`)) return;
    setIsMutating(true);
    try {
      await runWithToast(async () => {
        const response = await apiFetch(`/api/v1/patients/pediatrics/${row._id || row.patientCode}`, { method: "DELETE" });
        if (!response.ok) throw new Error("Failed to delete pediatric patient");
        return response.json();
      }, {
        loading: "Deleting pediatric patient...",
        success: "Patient deleted",
        error: "Failed to delete pediatric patient",
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patients.all, exact: false });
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

  const handleOpenChange = (open: boolean) => {
    setIsAddPatientOpen(open);
    if (!open) {
      setSelectedPatient(null);
    }
  };

  // Transform patient data for the table
  const transformPatientData = (patients: any[]) => {
    return patients.map(patient => ({
      patientCode: patient.patientCode,
      name: patient.patientName,
      clinics: getReferredClinics(patient.referrals || {}),
      _id: patient._id,
      ...patient
    }));
  };

  // Helper function to get referred clinics from referrals object
  const getReferredClinics = (referrals: any) => {
    const clinicMap: { [key: string]: string } = {
      internalMedicine: "Internal Medicine",
      cardiology: "Cardiology",
      surgery: "Surgery",
      ophthalmology: "Ophthalmology",
      obstetricGynecology: "Obstetrics & Gynecology",
      ENT: "ENT",
      dermatology: "Dermatology",
      orthopedics: "Orthopedics",
      dental: "Dental",
      goHome: "Go Home",
      pediatrics: "Pediatrics",
    };

    return Object.entries(referrals)
      .filter(([_, value]) => value === true)
      .map(([key, _]) => clinicMap[key] || key);
  };

  const transformedPatients = transformPatientData(pediatricPatients);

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
        <span className="font-medium text-sm text-slate-900">{value}</span>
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
              className="text-xs bg-green-50 text-green-700 border-green-200"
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
            key: "actions",
            header: "Remove",
            sortable: false,
            width: "w-24",
            render: (value: unknown, row: { _id: string; patientCode: string; name: string }) => {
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
                    void handleDeletePatient(row);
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
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Pediatric Patient Management</h1>
          <p className="text-slate-500 mt-1">Monitor and manage all pediatric patients in the convoy</p>
        </div>
        <div className="flex items-center space-x-2">
          {canEdit && (
            <Button 
              onClick={() => setIsAddPatientOpen(true)}
              disabled={isMutating}
              className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200"
            >
              <UserPlus className="w-4 h-4 mr-2" />
              New Pediatric Patient
            </Button>
          )}
        </div>
      </div>

      {/* Add Patient Form */}
      <AddPediatricPatientForm
        open={isAddPatientOpen}
        onOpenChange={handleOpenChange}
        onSubmit={handleSubmit}
        isSubmitting={isMutating}
        initialData={selectedPatient ?? undefined}
      />

      {/* Stats Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-slate-500">Total Patients</p>
               <p className="text-3xl font-bold text-slate-900 mt-1">
                 {patientsTableLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : pediatricPagination.total}
               </p>
             </div>
             <div className="p-3 bg-pink-50 rounded-xl">
               <Baby className="w-6 h-6 text-pink-500" />
             </div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-slate-500">Active Patients</p>
               <p className="text-3xl font-bold text-slate-900 mt-1">
                 {patientsTableLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : pediatricPatients.filter(p => !(p as any).referrals?.goHome).length}
               </p>
             </div>
             <div className="p-3 bg-blue-50 rounded-xl">
               <Stethoscope className="w-6 h-6 text-blue-500" />
             </div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-slate-500">Referred to Clinics</p>
               <p className="text-3xl font-bold text-slate-900 mt-1">
                 {patientsTableLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : pediatricPatients.filter(p => Object.values((p as any).referrals || {}).some(v => v)).length}
               </p>
             </div>
             <div className="p-3 bg-orange-50 rounded-xl">
               <Clock className="w-6 h-6 text-orange-500" />
             </div>
          </CardContent>
        </Card>
      </div>

      {/* Error Display */}
      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4">
            <p className="text-red-800 text-sm">Error loading pediatric patients: {error}</p>
          </CardContent>
        </Card>
      )}

      {/* Patient Database */}
      <Card className="border-slate-100 shadow-sm bg-white">
        <CardHeader className="border-b border-slate-100 px-6 py-4">
          <CardTitle className="text-lg font-bold text-slate-900">All Pediatric Patients Database</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable 
            data={transformedPatients} 
            columns={patientColumns}
            pageSize={pageSize}
            tableLayout="auto"
            manualPagination
            currentPage={currentPage}
            totalPages={pediatricPagination?.pages || 1}
            totalItems={pediatricPagination?.total || transformedPatients.length}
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

