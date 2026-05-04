import React, { useState, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import { resolvePatientCode } from "../utils/patientDisplay";
import { formatLocalDateTime } from "../utils/dateTime";
import type { LabTest } from "../lib/types/domain";
import { useCanEdit } from "../hooks/useCanEdit";
import { runWithToast } from "../lib/mutationFeedback";
import { useFormTelemetry } from "../lib/formTelemetry";
import { createLabTestApi, updateLabTestApi } from "../lib/labsApi";
import {
  queryKeys,
  type LabsStatusFilter,
  useAdultPatientsQuery,
  usePediatricPatientsQuery,
  useRecentLabTestsQuery,
} from "../lib/queries";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Badge } from "@ui/badge";
import { DataTable } from "@ui/data-table";
import { Button } from "@ui/button";
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from "@ui/drawer";
import { Input } from "@ui/input";
import { Label } from "@ui/label";
import { RadioGroup, RadioGroupItem } from "@ui/radio-group";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@ui/select";
import { PatientSelectCombobox } from "@ui/patient-select-combobox";
import { HorizontalLine } from "@ui/horizontal-line";

interface UrineLabsModuleProps {
  activeLabSection?: string;
}

// Pre-defined options for urine fields
const urineColours = ["Yellow", "Straw", "Amber", "Orange", "Red", "Brown", "Green", "Blue"];
const urineClarity = ["Clear", "Slightly Cloudy", "Cloudy", "Turbid", "Flocculent"];
const absentPresentOptions = ["-ve", "+ve", "Absent", "Present"];
const urineOdours = ["Aromatic", "Fruity", "Ammoniacal", "Foul", "Maple Syrup"];
const urineWBCsRBCsOptions = ["0-2/HPF", "2-5/HPF", "5-10/HPF", ">10/HPF", "Present", "Absent"];
const urineGlucoseOptions = ["Negative", "+", "++", "+++", "++++"];
const urineProteinOptions = ["Negative", "Trace", "+", "++", "+++", "++++"];
const urineKetoneOptions = ["Negative", "+", "++", "+++"];
const urineBilirubinOptions = ["Negative", "+", "++", "+++"];
const urineUrobilinogenOptions = ["Normal", "Increased", "Decreased"];
const urineNitriteOptions = ["Negative", "Positive"];
const urineLeukocyteOptions = ["Negative", "Trace", "+", "++", "+++"];
const urineBloodOptions = ["Negative", "Trace", "+", "++", "+++"];
const urineSpecificGravityOptions = ["1.000", "1.005", "1.010", "1.015", "1.020", "1.025", "1.030"];
const urinePHOptions = ["4.5", "5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0"];
const urineCrystalsOptions = ["Absent", "Present (Calcium Oxalate)", "Present (Triple Phosphate)", "Present (Uric Acid)", "Present (Cystine)"];
const urineCastsOptions = ["Absent", "Hyaline", "RBC Casts", "WBC Casts", "Granular", "Waxy"];
const urineBacteriaOptions = ["Absent", "Few", "Moderate", "Many"];
const urineYeastOptions = ["Absent", "Present"];

export function UrineLabsModule({ activeLabSection }: UrineLabsModuleProps) {
  const queryClient = useQueryClient();
  const canEdit = useCanEdit();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<LabsStatusFilter>("in");
  const recentLabsQuery = useRecentLabTestsQuery({
    page: 1,
    limit: 500,
    search: searchTerm,
    testType: "urine",
    includeFinished: false,
    statusFilter,
  });
  const urineStatusOptionsQuery = useRecentLabTestsQuery({
    page: 1,
    limit: 500,
    search: "",
    testType: "urine",
    includeFinished: false,
    statusFilter: "all",
  });
  const recentTests = recentLabsQuery.data?.data ?? [];
  const urineStatusOptionsTests = urineStatusOptionsQuery.data?.data ?? [];
  const labsTableLoading = recentLabsQuery.isLoading;
  const labsTableRefreshing =
    recentLabsQuery.isFetching && !recentLabsQuery.isLoading && Boolean(recentLabsQuery.data);

  // Urine Test Dialog States
  const [isUrineDialogOpen, setIsUrineDialogOpen] = useState(false);
  const { markSubmitted: markUrineSubmitted } = useFormTelemetry(
    "enter-urine-results",
    "Enter Urine Lab Results",
    isUrineDialogOpen,
  );
  const adultPatientsQ = useAdultPatientsQuery({
    page: 1,
    limit: 500,
    search: "",
    enabled: isUrineDialogOpen,
  });
  const pedPatientsQ = usePediatricPatientsQuery({
    page: 1,
    limit: 500,
    search: "",
    enabled: isUrineDialogOpen,
  });
  const adultPatients = adultPatientsQ.data?.data ?? [];
  const pediatricPatients = pedPatientsQ.data?.data ?? [];
  const existingUrineByPatient = useMemo(() => {
    const map = new Map<string, LabTest>();
    for (const test of urineStatusOptionsTests) {
      if (test.testType !== "urine" || !test.patientId) continue;
      const prev = map.get(test.patientId);
      const ts = test.testDate || test.createdAt || "";
      const prevTs = prev ? (prev.testDate || prev.createdAt || "") : "";
      if (!prev || ts > prevTs) map.set(test.patientId, test);
    }
    return map;
  }, [urineStatusOptionsTests]);

  const patientOptions = useMemo(
    () => [
      ...adultPatients
        .filter((p) => existingUrineByPatient.get(p._id)?.status === "in")
        .map((p) => ({
        id: p._id,
        label: `${p.patientName} (${p.patientCode})`,
        badgeLabel: existingUrineByPatient.has(p._id) ? "Existing" : undefined,
      })),
      ...pediatricPatients
        .filter((p) => existingUrineByPatient.get(p._id)?.status === "in")
        .map((p) => ({
        id: p._id,
        label: `${p.patientName} (${p.patientCode})`,
        badgeLabel: existingUrineByPatient.has(p._id) ? "Existing" : undefined,
      })),
    ],
    [adultPatients, existingUrineByPatient, pediatricPatients]
  );

  const filteredPatients = useMemo(
    () =>
      recentTests
        .filter((t) => t.testType === "urine")
        .map((t) => {
          const lt = t as LabTest;
          return {
            testId: t._id,
            patientCode: resolvePatientCode(
              t.patientId,
              adultPatients,
              pediatricPatients,
              lt.patientCode
            ),
            name: t.patientName,
            patientId: t.patientId,
            time: formatLocalDateTime(lt.testDate || lt.createdAt),
            urine: t.status,
            raw: lt,
          };
        }),
    [recentTests, adultPatients, pediatricPatients]
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [urinePatientId, setUrinePatientId] = useState("");

  // Physical data
  const [urineColour, setUrineColour] = useState("");
  const [urineClarityState, setUrineClarityState] = useState("");
  const [urineOdour, setUrineOdour] = useState("");

  // Chemical data
  const [urineGlucose, setUrineGlucose] = useState("");
  const [urineProtein, setUrineProtein] = useState("");
  const [urineKetone, setUrineKetone] = useState("");
  const [urineBilirubin, setUrineBilirubin] = useState("");
  const [urineUrobilinogen, setUrineUrobilinogen] = useState("");
  const [urineNitrite, setUrineNitrite] = useState("");
  const [urineLeukocyteEsterase, setUrineLeukocyteEsterase] = useState("");
  const [urineBlood, setUrineBlood] = useState("");
  const [urineSpecificGravity, setUrineSpecificGravity] = useState("");
  const [urinePH, setUrinePH] = useState("");

  // Microscopic data
  const [urineWBCs, setUrineWBCs] = useState("");
  const [urineRBCs, setUrineRBCs] = useState("");
  const [urineEpithelialCells, setUrineEpithelialCells] = useState("");
  const [urineCrystals, setUrineCrystals] = useState("");
  const [urineCasts, setUrineCasts] = useState("");
  const [urineBacteria, setUrineBacteria] = useState("");
  const [urineYeast, setUrineYeast] = useState("");
  const [urineMucusThreads, setUrineMucusThreads] = useState("");
  const getUrineSnapshotFromForm = () => ({
    urineColour,
    urineClarityState,
    urineGlucose,
    urineProtein,
    urineKetone,
    urineBlood,
    urineSpecificGravity,
    urinePH,
    urineWBCs,
    urineRBCs,
  });
  const getUrineSnapshotFromTest = (test: LabTest) => ({
    urineColour: test.urineAnalysis?.color ?? "",
    urineClarityState: test.urineAnalysis?.appearance ?? "",
    urineGlucose: test.urineAnalysis?.glucose ?? "",
    urineProtein: test.urineAnalysis?.protein ?? "",
    urineKetone: test.urineAnalysis?.ketones ?? "",
    urineBlood: test.urineAnalysis?.blood ?? "",
    urineSpecificGravity:
      test.urineAnalysis?.specificGravity !== undefined
        ? String(test.urineAnalysis.specificGravity)
        : "",
    urinePH: test.urineAnalysis?.pH !== undefined ? String(test.urineAnalysis.pH) : "",
    urineWBCs:
      test.urineAnalysis?.WBC !== undefined ? String(test.urineAnalysis.WBC) : "",
    urineRBCs:
      test.urineAnalysis?.RBC !== undefined ? String(test.urineAnalysis.RBC) : "",
  });
  const isUrineSnapshotEmpty = (snap: Record<string, string>) =>
    Object.values(snap).every((v) => String(v).trim() === "");
  const hasUrineDraftData = () =>
    Boolean(
      editingTestId ||
      urineColour ||
      urineClarityState ||
      urineOdour ||
      urineGlucose ||
      urineProtein ||
      urineKetone ||
      urineBilirubin ||
      urineUrobilinogen ||
      urineNitrite ||
      urineLeukocyteEsterase ||
      urineBlood ||
      urineSpecificGravity ||
      urinePH ||
      urineWBCs ||
      urineRBCs ||
      urineEpithelialCells ||
      urineCrystals ||
      urineCasts ||
      urineBacteria ||
      urineYeast ||
      urineMucusThreads
    );

  const handleSubmitUrine = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!urinePatientId) {
      toast.error("Select a patient");
      return;
    }
    const latestUrineStatus = existingUrineByPatient.get(urinePatientId)?.status;
    if (latestUrineStatus !== "in") {
      toast.error("Tag patient IN from Labs In/Out first");
      return;
    }
    const sg = parseFloat(urineSpecificGravity);
    const ph = parseFloat(urinePH);
    const wbc = parseFloat(urineWBCs);
    const rbc = parseFloat(urineRBCs);
    setIsSubmitting(true);
    try {
      const p = [...adultPatients, ...pediatricPatients].find(
        (x) => x._id === urinePatientId
      );
      await runWithToast(
        () =>
        editingTestId
          ? updateLabTestApi(editingTestId, {
              patientId: urinePatientId,
              patientName: p?.patientName || "Patient",
              patientCode: p?.patientCode,
              status: "completed",
              urineAnalysis: {
                color: urineColour || undefined,
                appearance: urineClarityState || undefined,
                specificGravity: Number.isFinite(sg) ? sg : undefined,
                pH: Number.isFinite(ph) ? ph : undefined,
                protein: urineProtein || undefined,
                glucose: urineGlucose || undefined,
                ketones: urineKetone || undefined,
                blood: urineBlood || undefined,
                WBC: Number.isFinite(wbc) ? wbc : undefined,
                RBC: Number.isFinite(rbc) ? rbc : undefined,
              },
            })
          : createLabTestApi({
          patientId: urinePatientId,
          patientName: p?.patientName || "Patient",
          patientCode: p?.patientCode,
          testType: "urine",
          status: "completed",
          urineAnalysis: {
            color: urineColour || undefined,
            appearance: urineClarityState || undefined,
            specificGravity: Number.isFinite(sg) ? sg : undefined,
            pH: Number.isFinite(ph) ? ph : undefined,
            protein: urineProtein || undefined,
            glucose: urineGlucose || undefined,
            ketones: urineKetone || undefined,
            blood: urineBlood || undefined,
            WBC: Number.isFinite(wbc) ? wbc : undefined,
            RBC: Number.isFinite(rbc) ? rbc : undefined,
          },
        }),
      {
        loading: editingTestId ? "Updating urine lab..." : "Saving urine lab...",
        success: editingTestId ? "Urine lab updated" : "Urine lab saved",
        error: editingTestId ? "Failed to update" : "Failed to save",
      });
      void queryClient.invalidateQueries({ queryKey: ["labs", "recent"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.labs.statistics });
    } catch {
      return;
    } finally {
      setIsSubmitting(false);
    }
    markUrineSubmitted();
    setIsUrineDialogOpen(false);
    setEditingTestId(null);
    setUrinePatientId("");
    setUrineColour("");
    setUrineClarityState("");
    setUrineOdour("");
    setUrineGlucose("");
    setUrineProtein("");
    setUrineKetone("");
    setUrineBilirubin("");
    setUrineUrobilinogen("");
    setUrineNitrite("");
    setUrineLeukocyteEsterase("");
    setUrineBlood("");
    setUrineSpecificGravity("");
    setUrinePH("");
    setUrineWBCs("");
    setUrineRBCs("");
    setUrineEpithelialCells("");
    setUrineCrystals("");
    setUrineCasts("");
    setUrineBacteria("");
    setUrineYeast("");
    setUrineMucusThreads("");
  };

  const handleRowClick = (row: { testId?: string; raw?: LabTest }) => {
    if (!canEdit || !row.testId || !row.raw) return;
    const test = row.raw;
    setEditingTestId(row.testId);
    setIsUrineDialogOpen(true);
    setUrinePatientId(test.patientId ?? "");
    setUrineColour(test.urineAnalysis?.color ?? "");
    setUrineClarityState(test.urineAnalysis?.appearance ?? "");
    setUrineGlucose(test.urineAnalysis?.glucose ?? "");
    setUrineProtein(test.urineAnalysis?.protein ?? "");
    setUrineKetone(test.urineAnalysis?.ketones ?? "");
    setUrineBlood(test.urineAnalysis?.blood ?? "");
    setUrineSpecificGravity(
      test.urineAnalysis?.specificGravity !== undefined
        ? String(test.urineAnalysis.specificGravity)
        : ""
    );
    setUrinePH(test.urineAnalysis?.pH !== undefined ? String(test.urineAnalysis.pH) : "");
    setUrineWBCs(
      test.urineAnalysis?.WBC !== undefined ? String(test.urineAnalysis.WBC) : ""
    );
    setUrineRBCs(
      test.urineAnalysis?.RBC !== undefined ? String(test.urineAnalysis.RBC) : ""
    );
  };

  const renderLabStatusBadge = (value: string) => {
    if (value === "required") {
      return (
        <Badge variant="orange">
          Required
        </Badge>
      );
    }
    if (value === "in" || value === "pending") {
      return <Badge variant="default" className="bg-green-500 hover:bg-green-500">In</Badge>;
    }
    if (value === "out" || value === "completed") {
      return <Badge variant="default" className="bg-red-500 hover:bg-red-500">Out</Badge>;
    }
    return <Badge variant="outline">{value}</Badge>;
  };

  const getDynamicLabColumns = () => {
    const commonColumns = [
      {
        key: 'patientCode',
        header: 'Patient code',
        width: 'w-40',
        render: (value: string) => (
          <span className="font-mono text-xs font-medium whitespace-nowrap">{value}</span>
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
    ];

    return [
      ...commonColumns,
      {
        key: 'urine',
        header: 'Urine',
        width: 'w-16 text-center',
        render: (value: string) => renderLabStatusBadge(value)
      },
      {
        key: 'time',
        header: 'Created At',
        width: 'w-48',
        render: (value: string) => (
          <span className="text-xs text-slate-600 whitespace-nowrap">{value}</span>
        )
      },
    ];
  };

  const labColumns = getDynamicLabColumns();

  const getLabSectionTitle = (section: string | undefined) => {
    if (!section || section === "labs") {
      return "Labs";
    }
    const sectionName = section.replace("labs-", "").replace(/_/g, ' ');
    return `${sectionName.charAt(0).toUpperCase() + sectionName.slice(1)} Lab`;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
    <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
      <CardHeader className="bg-white border-b border-slate-100 [.border-b]:pb-6 py-5">
        <div>
          <CardTitle className="text-xl font-bold text-slate-900">
            {getLabSectionTitle(activeLabSection)}
          </CardTitle>
          <p className="text-sm text-slate-500 mt-1">Manage lab requests and results status</p>
        </div>
        <CardAction className="self-center">
          <div className="flex items-center gap-2">
          {canEdit ? (
          <Drawer direction="bottom" open={isUrineDialogOpen} onOpenChange={setIsUrineDialogOpen}>
          <DrawerTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-white shadow-md shadow-green-200">
              Add Patient to Urine Lab
            </Button>
          </DrawerTrigger>
          <DrawerContent fullscreen className="p-0 gap-0">
            <div className="w-full h-full bg-white dark:bg-slate-900 overflow-y-auto">
            <DrawerHeader className="px-4 md:px-6">
              <div className="w-full flex justify-end">
                <Button variant="ghost" size="icon" onClick={() => setIsUrineDialogOpen(false)}>
                  <X className="w-5 h-5" />
                </Button>
              </div>
              <DrawerTitle>{editingTestId ? "Edit Urine Lab" : "Add Patient to Urine Lab"}</DrawerTitle>
              <DrawerDescription>
                Enter patient details and assign their urine lab status.
              </DrawerDescription>
            </DrawerHeader>
            <form onSubmit={handleSubmitUrine} className="w-full px-4 md:px-6 pb-6">
              <div className="flex flex-col gap-4 py-4 w-full [&>div]:border-b [&>div]:border-slate-100 [&>div]:pb-3 dark:[&>div]:border-slate-800">
                <div className="flex items-center gap-4">
                  <Label htmlFor="urine-lab-patient" className="text-left w-40">
                    Patient{" "}
                    <span className="text-destructive" aria-hidden>
                      *
                    </span>
                  </Label>
                  <PatientSelectCombobox
                    id="urine-lab-patient"
                    required
                    value={urinePatientId}
                    onValueChange={(id) => {
                      setUrinePatientId(id);
                      const existing = existingUrineByPatient.get(id);
                      if (existing) {
                        const current = getUrineSnapshotFromForm();
                        const existingSnapshot = getUrineSnapshotFromTest(existing);
                        const hasUserInput = !isUrineSnapshotEmpty(current);
                        const sameAsExisting =
                          JSON.stringify(current) === JSON.stringify(existingSnapshot);
                        if (hasUserInput && !sameAsExisting) {
                          const shouldFill = window.confirm(
                            "Would you like to fill in the existing patient data or leave as is?",
                          );
                          if (!shouldFill) {
                            setEditingTestId(null);
                            return;
                          }
                        }
                        handleRowClick({ testId: existing._id, raw: existing });
                      } else {
                        setEditingTestId(null);
                      }
                    }}
                    options={patientOptions}
                    placeholder="Select patient"
                    triggerClassName="flex-1"
                  />
                </div>

                {/* Physical Examination */}
                <h3 className="text-md font-semibold mt-4 w-full">Physical Examination</h3>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Colour</Label>
                  <Select value={urineColour} onValueChange={setUrineColour}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select colour" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineColours.map((colour) => (
                        <SelectItem key={colour} value={colour}>{colour}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Clarity</Label>
                  <Select value={urineClarityState} onValueChange={setUrineClarityState}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select clarity" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineClarity.map((clarity) => (
                        <SelectItem key={clarity} value={clarity}>{clarity}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Odour</Label>
                  <Select value={urineOdour} onValueChange={setUrineOdour}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select odour" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineOdours.map((odour) => (
                        <SelectItem key={odour} value={odour}>{odour}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Chemical Examination */}
                <HorizontalLine className="my-4" />
                <h3 className="text-md font-semibold mt-4 w-full">Chemical Examination</h3>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Glucose</Label>
                  <Select value={urineGlucose} onValueChange={setUrineGlucose}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select glucose status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineGlucoseOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Protein</Label>
                  <Select value={urineProtein} onValueChange={setUrineProtein}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select protein status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineProteinOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Ketone</Label>
                  <Select value={urineKetone} onValueChange={setUrineKetone}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select ketone status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineKetoneOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Bilirubin</Label>
                  <Select value={urineBilirubin} onValueChange={setUrineBilirubin}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select bilirubin status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineBilirubinOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Urobilinogen</Label>
                  <Select value={urineUrobilinogen} onValueChange={setUrineUrobilinogen}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select urobilinogen status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineUrobilinogenOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Nitrite</Label>
                  <Select value={urineNitrite} onValueChange={setUrineNitrite}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select nitrite status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineNitriteOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Leukocyte Esterase</Label>
                  <Select value={urineLeukocyteEsterase} onValueChange={setUrineLeukocyteEsterase}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select leukocyte esterase status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineLeukocyteOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Blood</Label>
                  <Select value={urineBlood} onValueChange={setUrineBlood}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select blood status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineBloodOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Specific Gravity</Label>
                  <Select value={urineSpecificGravity} onValueChange={setUrineSpecificGravity}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select specific gravity" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineSpecificGravityOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">pH</Label>
                  <Select value={urinePH} onValueChange={setUrinePH}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select pH" />
                    </SelectTrigger>
                    <SelectContent>
                      {urinePHOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Microscopic Examination */}
                <h3 className="text-md font-semibold mt-4 w-full">Microscopic Examination</h3>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">WBCs</Label>
                  <Select value={urineWBCs} onValueChange={setUrineWBCs}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select WBCs status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineWBCsRBCsOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">RBCs</Label>
                  <Select value={urineRBCs} onValueChange={setUrineRBCs}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select RBCs status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineWBCsRBCsOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Epithelial Cells</Label>
                  <Select value={urineEpithelialCells} onValueChange={setUrineEpithelialCells}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select epithelial cells status" />
                    </SelectTrigger>
                    <SelectContent>
                      {absentPresentOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Crystals</Label>
                  <Select value={urineCrystals} onValueChange={setUrineCrystals}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select crystals status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineCrystalsOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Casts</Label>
                  <Select value={urineCasts} onValueChange={setUrineCasts}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select casts status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineCastsOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Bacteria</Label>
                  <Select value={urineBacteria} onValueChange={setUrineBacteria}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select bacteria status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineBacteriaOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Yeast</Label>
                  <Select value={urineYeast} onValueChange={setUrineYeast}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select yeast status" />
                    </SelectTrigger>
                    <SelectContent>
                      {urineYeastOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-4">
                  <Label className="text-left w-40">Mucus Threads</Label>
                  <Select value={urineMucusThreads} onValueChange={setUrineMucusThreads}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Select mucus threads status" />
                    </SelectTrigger>
                    <SelectContent>
                      {absentPresentOptions.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

              </div>
              <DrawerFooter className="gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsUrineDialogOpen(false);
                    setEditingTestId(null);
                  }}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {editingTestId ? "Update lab" : "Save changes"}
                </Button>
              </DrawerFooter>
            </form>
            </div>
          </DrawerContent>
          </Drawer>
          ) : null}
          </div>
        </CardAction>
      </CardHeader>
      <CardContent className="p-0">
        <div className="flex justify-end pl-4 pr-0 pt-4">
          <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden">
            {(["in", "out", "all"] as LabsStatusFilter[]).map((option, idx) => {
              const active = statusFilter === option;
              return (
                <React.Fragment key={option}>
                  {idx > 0 && <div className="h-7 w-px bg-slate-300" />}
                  <button
                    type="button"
                    className={`px-4 py-2.5 text-sm font-semibold tracking-wide transition-colors ${
                      active ? "bg-primary text-white shadow-sm" : "text-slate-700 hover:bg-slate-100"
                    }`}
                    onClick={() => setStatusFilter(option)}
                  >
                    {option.toUpperCase()}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>
        <DataTable
          columns={labColumns}
          data={filteredPatients}
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          isLoading={labsTableLoading}
          isRefreshing={labsTableRefreshing}
          onRowClick={canEdit ? handleRowClick : undefined}
        />
      </CardContent>
    </Card>
    </div>
  );
}

