import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Button } from "@ui/button";
import {
  Users,
  Stethoscope,
  TestTube,
  Activity,
  Loader2,
  AlertTriangle,
  Package,
  ArrowRight,
} from "lucide-react";
import {
  useAdultPatientsQuery,
  useClinicStatisticsQuery,
  useLabStatisticsQuery,
  usePediatricPatientsQuery,
  useMedicinesQuery,
} from "../lib/queries";

/** Show placeholder while metrics are loading or missing. */
function fmtCount(n: number | null | undefined, loading: boolean) {
  if (loading) return "—";
  if (n === null || n === undefined) return "—";
  return String(n);
}

export function Dashboard() {
  const navigate = useNavigate();
  const adultPatientsQuery = useAdultPatientsQuery({ page: 1, limit: 1 });
  const pediatricPatientsQuery = usePediatricPatientsQuery({ page: 1, limit: 1 });
  const labStatsQuery = useLabStatisticsQuery();
  const clinicStatsQuery = useClinicStatisticsQuery();
  const medicinesQuery = useMedicinesQuery();

  const adultPagination = adultPatientsQuery.data?.pagination;
  const pediatricPagination = pediatricPatientsQuery.data?.pagination;
  const labStats = labStatsQuery.data?.data;
  const clinicStats = clinicStatsQuery.data?.data;
  const patientsLoading =
    adultPatientsQuery.isLoading || pediatricPatientsQuery.isLoading;
  const labsLoading = labStatsQuery.isLoading;
  const clinicsLoading = clinicStatsQuery.isLoading;
  const pharmacyLoading = medicinesQuery.isLoading;

  const metricsLoading = patientsLoading || labsLoading || clinicsLoading || pharmacyLoading;

  const clinicReferrals = useMemo(() => {
    const v = clinicStats?.visitsByClinic ?? {};
    const totalVisits = clinicStats?.totalVisits ?? 0;
    const rows = [
      { id: "internal-medicine" as const, title: "Internal Medicine" },
      { id: "pediatrics-clinic" as const, title: "Pediatrics" },
      { id: "cardiology" as const, title: "Cardiology" },
      { id: "dental" as const, title: "Dental" },
    ];
    return rows.map(({ id, title }) => {
      const count = v[id] ?? 0;
      const pct =
        totalVisits > 0 ? Math.round((count / totalVisits) * 100) : 0;
      return { title, done: count, total: totalVisits || count, pct, icon: Stethoscope };
    });
  }, [clinicStats]);

  const labNumbers = useMemo(() => {
    const by = labStats?.testsByType;
    const totalT = labStats?.totalTests ?? 0;
    const completed = labStats?.completedTests ?? 0;
    const rows = [
      { key: "blood" as const, title: "Blood Labs" },
      { key: "urine" as const, title: "Urine Labs" },
      { key: "stool" as const, title: "Stool Labs" },
    ];
    return rows.map(({ key, title }) => {
      const typeCount = by?.[key] ?? 0;
      const done =
        totalT > 0
          ? Math.round(typeCount * (completed / totalT))
          : 0;
      const pct = totalT > 0 ? Math.round((typeCount / totalT) * 100) : 0;
      return { title, done, total: typeCount, barPct: pct, icon: TestTube };
    });
  }, [labStats]);

  const totalClinicReferrals = clinicStats?.totalVisits ?? 0;
  const totalLabSamples = labStats?.totalTests ?? 0;
  const medicines = useMemo(() => medicinesQuery.data?.data ?? [], [medicinesQuery.data?.data]);
  const unlistedMedicines = useMemo(
    () =>
      medicines
        .filter((medicine) => String(medicine.barcode || "").startsWith("PENDING-"))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()),
    [medicines]
  );

  const breachedThresholdRows = useMemo(() => {
    const rows: Array<{
      medicineName: string;
      kindName: string;
      quantity: number;
      threshold: number;
      shortage: number;
    }> = [];

    for (const med of medicines) {
      for (const kind of med.kinds ?? []) {
        const threshold = kind.warningThreshold;
        if (threshold === undefined || threshold === null || threshold < 0) continue;
        if (kind.quantity <= threshold) {
          rows.push({
            medicineName: med.name,
            kindName: kind.kindName,
            quantity: kind.quantity,
            threshold,
            shortage: Math.max(0, threshold - kind.quantity),
          });
        }
      }
    }

    return rows.sort((a, b) => {
      if (a.shortage !== b.shortage) return b.shortage - a.shortage;
      return a.quantity - b.quantity;
    });
  }, [medicines]);

  const stats = [
    {
      title: "Adult Patients",
      value: fmtCount(adultPagination?.total, patientsLoading),
      icon: Users,
    },
    {
      title: "Pediatric Patients",
      value: fmtCount(pediatricPagination?.total, patientsLoading),
      icon: Users,
    },
    {
      title: "Total Clinic Referrals",
      value: fmtCount(totalClinicReferrals, clinicsLoading),
      icon: Stethoscope,
    },
    {
      title: "Total Lab Samples",
      value: fmtCount(totalLabSamples, labsLoading),
      icon: TestTube,
    },
  ];

  const getProgressPercentage = (done: number, total: number) => {
    if (!total) return 0;
    return Math.round((done / total) * 100);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex items-center gap-3">
        <div className="w-1.5 h-8 bg-primary rounded-full"></div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Dashboard</h1>
          <p className="text-slate-500 text-sm">
            Key metrics for the medical convoy
            {metricsLoading && (
              <span className="inline-flex items-center gap-1 ml-2 text-primary">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Updating…
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <Card
              key={index}
              className="group gap-1 border-slate-100 shadow-sm bg-white overflow-hidden hover:shadow-md transition-all duration-200"
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 pt-3 pb-1">
                <CardTitle className="text-sm font-medium text-slate-500 group-hover:!text-primary transition-colors">
                  {stat.title}
                </CardTitle>
                <div className="p-1 rounded-lg bg-transparent text-primary dark:text-emerald-400">
                  <Icon className="w-4 h-4" />
                </div>
              </CardHeader>
              <CardContent className="px-4 pb-3">
                <div className="text-3xl font-bold tracking-tight text-slate-900">{stat.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card className="border-amber-100 shadow-sm bg-white overflow-hidden dark:bg-slate-900 dark:border-amber-900/40">
          <CardHeader className="border-b border-amber-100 pb-3 dark:border-amber-900/40 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400" />
                <CardTitle className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Pharmacy Threshold Monitor
                </CardTitle>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 border-amber-200 text-amber-900 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-100 dark:hover:bg-amber-950/50"
                onClick={() => navigate("/pharmacy/inventory")}
              >
                Open inventory
                <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden />
              </Button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kinds with active threshold where quantity is below or equal to threshold.
            </p>
          </CardHeader>
          <CardContent className="p-0">
            {pharmacyLoading ? (
              <div className="px-6 py-8 text-sm text-slate-500 dark:text-slate-400 inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading pharmacy monitor...
              </div>
            ) : breachedThresholdRows.length === 0 ? (
              <div className="px-6 py-8 text-sm text-slate-500 dark:text-slate-400 inline-flex items-center gap-2">
                <Package className="w-4 h-4" />
                No threshold breaches right now.
              </div>
            ) : (
              <div className="overflow-auto max-h-[11rem]">
                <table className="w-full text-sm">
                  <thead className="bg-amber-50 border-b border-amber-100 dark:bg-amber-950 dark:border-amber-800/60">
                    <tr>
                      <th className="sticky top-0 z-10 text-left px-4 py-2.5 font-semibold text-slate-700 bg-amber-50 dark:text-amber-100 dark:bg-amber-950">
                        Medicine
                      </th>
                      <th className="sticky top-0 z-10 text-left px-4 py-2.5 font-semibold text-slate-700 bg-amber-50 dark:text-amber-100 dark:bg-amber-950">
                        Kind
                      </th>
                      <th className="sticky top-0 z-10 text-right px-4 py-2.5 font-semibold text-slate-700 bg-amber-50 dark:text-amber-100 dark:bg-amber-950">
                        Quantity
                      </th>
                      <th className="sticky top-0 z-10 text-right px-4 py-2.5 font-semibold text-slate-700 bg-amber-50 dark:text-amber-100 dark:bg-amber-950">
                        Threshold
                      </th>
                      <th className="sticky top-0 z-10 text-right px-4 py-2.5 font-semibold text-slate-700 bg-amber-50 dark:text-amber-100 dark:bg-amber-950">
                        Shortage
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {breachedThresholdRows.map((row, idx) => (
                      <tr
                        key={`${row.medicineName}-${row.kindName}-${row.threshold}-${idx}`}
                        className="border-b border-slate-100 last:border-b-0 dark:border-slate-700/80"
                      >
                        <td className="px-4 py-2.5 text-slate-900 font-medium dark:text-slate-100">
                          {row.medicineName}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{row.kindName}</td>
                        <td className="px-4 py-2.5 text-right text-slate-900 dark:text-slate-100">{row.quantity}</td>
                        <td className="px-4 py-2.5 text-right text-slate-700 dark:text-slate-300">{row.threshold}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-amber-700 dark:text-amber-400">
                          {row.shortage}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-red-100 shadow-sm bg-white overflow-hidden dark:bg-slate-900 dark:border-red-900/40">
          <CardHeader className="border-b border-red-100 pb-3 dark:border-red-900/40 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Package className="w-5 h-5 shrink-0 text-red-600 dark:text-red-400" />
                <CardTitle className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Unlisted Medicines
                </CardTitle>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 border-red-200 text-red-900 hover:bg-red-50 dark:border-red-800 dark:text-red-100 dark:hover:bg-red-950/50"
                onClick={() => navigate("/pharmacy/unlisted-medicines")}
              >
                Open unlisted
                <ArrowRight className="w-4 h-4 ml-1.5" aria-hidden />
              </Button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Medicines created from clinic treatments and still pending inventory completion.
            </p>
          </CardHeader>
          <CardContent className="p-0">
            {pharmacyLoading ? (
              <div className="px-6 py-8 text-sm text-slate-500 dark:text-slate-400 inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading unlisted medicines...
              </div>
            ) : unlistedMedicines.length === 0 ? (
              <div className="px-6 py-8 text-sm text-slate-500 dark:text-slate-400 inline-flex items-center gap-2">
                <Package className="w-4 h-4" />
                No unlisted medicines right now.
              </div>
            ) : (
              <div className="overflow-auto max-h-[11rem]">
                <table className="w-full text-sm">
                  <thead className="bg-red-50 border-b border-red-100 dark:bg-red-950 dark:border-red-900/60">
                    <tr>
                      <th className="sticky top-0 z-10 text-left px-4 py-2.5 font-semibold text-slate-700 bg-red-50 dark:text-red-100 dark:bg-red-950">
                        Medicine
                      </th>
                      <th className="sticky top-0 z-10 text-left px-4 py-2.5 font-semibold text-slate-700 bg-red-50 dark:text-red-100 dark:bg-red-950">
                        Created At
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {unlistedMedicines.map((medicine) => (
                      <tr
                        key={medicine._id}
                        className="border-b border-slate-100 last:border-b-0 dark:border-slate-700/80"
                      >
                        <td className="px-4 py-2.5 text-slate-900 font-medium dark:text-slate-100">
                          {medicine.name}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                          {medicine.createdAt ? new Date(medicine.createdAt).toLocaleString() : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2 px-1">
          <Activity className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold text-slate-900">Clinic visits by type</h2>
        </div>
        <p className="text-xs text-slate-500 px-1 -mt-2">
          Bar shows each clinic&apos;s share of all recorded visits (done / total visits in system).
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {clinicReferrals.map((clinic, index) => {
            const Icon = clinic.icon;
            const percentage = getProgressPercentage(clinic.done, clinic.total);
            return (
              <Card
                key={index}
                className="gap-2 shadow-sm border-slate-100 hover:border-slate-200 hover:shadow-md transition-all duration-200 group"
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 pt-3 pb-1">
                  <CardTitle className="text-sm font-medium text-slate-700 group-hover:!text-primary transition-colors">
                    {clinic.title}
                  </CardTitle>
                  <div className="p-1.5 rounded-lg bg-green-50 text-primary group-hover:bg-primary group-hover:text-white dark:bg-transparent dark:text-emerald-400 dark:group-hover:bg-transparent dark:group-hover:text-emerald-300 transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-3 space-y-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold text-slate-900">{clinic.done}</span>
                    <span className="text-slate-400 text-sm font-medium">/ {clinic.total}</span>
                  </div>
                  <div className="space-y-1">
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-500 ease-out"
                        style={{ width: `${percentage}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-slate-500 font-medium text-right">
                      {percentage}% of all visits
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2 px-1">
          <TestTube className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold text-slate-900">Lab samples by type</h2>
        </div>
        <p className="text-xs text-slate-500 px-1 -mt-2">
          Completed per type is estimated from global completion rate; bar shows share of each type among all lab tests.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {labNumbers.map((lab, index) => {
            const Icon = lab.icon;
            const percentage = lab.barPct;
            return (
              <Card
                key={index}
                className="gap-2 shadow-sm border-slate-100 hover:border-slate-200 hover:shadow-md transition-all duration-200 group"
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 pt-3 pb-1">
                  <CardTitle className="text-sm font-medium text-slate-700 group-hover:!text-primary transition-colors">
                    {lab.title}
                  </CardTitle>
                  <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white dark:bg-transparent dark:text-blue-400 dark:group-hover:bg-transparent dark:group-hover:text-blue-300 transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-3 space-y-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold text-slate-900">{lab.done}</span>
                    <span className="text-slate-400 text-sm font-medium">/ {lab.total}</span>
                  </div>
                  <div className="space-y-1">
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all duration-500 ease-out"
                        style={{ width: `${percentage}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-slate-500 font-medium text-right">
                      {percentage}% of all lab tests
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
