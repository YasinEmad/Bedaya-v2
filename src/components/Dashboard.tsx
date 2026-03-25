import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Users, Stethoscope, TestTube, Activity, Loader2 } from "lucide-react";
import {
  useAdultPatientsQuery,
  useClinicStatisticsQuery,
  useLabStatisticsQuery,
  usePediatricPatientsQuery,
} from "../lib/queries";

/** Show placeholder while metrics are loading or missing. */
function fmtCount(n: number | null | undefined, loading: boolean) {
  if (loading) return "—";
  if (n === null || n === undefined) return "—";
  return String(n);
}

export function Dashboard() {
  const adultPatientsQuery = useAdultPatientsQuery({ page: 1, limit: 1 });
  const pediatricPatientsQuery = usePediatricPatientsQuery({ page: 1, limit: 1 });
  const labStatsQuery = useLabStatisticsQuery();
  const clinicStatsQuery = useClinicStatisticsQuery();

  const adultPagination = adultPatientsQuery.data?.pagination;
  const pediatricPagination = pediatricPatientsQuery.data?.pagination;
  const labStats = labStatsQuery.data?.data;
  const clinicStats = clinicStatsQuery.data?.data;
  const patientsLoading =
    adultPatientsQuery.isLoading || pediatricPatientsQuery.isLoading;
  const labsLoading = labStatsQuery.isLoading;
  const clinicsLoading = clinicStatsQuery.isLoading;

  const metricsLoading = patientsLoading || labsLoading || clinicsLoading;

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

  const stats = [
    {
      title: "Adult Patients",
      value: fmtCount(adultPagination?.total, patientsLoading),
      icon: Users,
      accent: true,
    },
    {
      title: "Pediatric Patients",
      value: fmtCount(pediatricPagination?.total, patientsLoading),
      icon: Users,
      accent: false,
    },
    {
      title: "Total Clinic Referrals",
      value: fmtCount(totalClinicReferrals, clinicsLoading),
      icon: Stethoscope,
      accent: false,
    },
    {
      title: "Total Lab Samples",
      value: fmtCount(totalLabSamples, labsLoading),
      icon: TestTube,
      accent: false,
    },
  ];

  const getProgressPercentage = (done: number, total: number) => {
    if (!total) return 0;
    return Math.round((done / total) * 100);
  };

  return (
    <div className="space-y-8 p-8 bg-slate-50/50 min-h-full fade-in">
      <div className="flex items-center gap-3 mb-8">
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <Card
              key={index}
              className={`border transition-all duration-200 hover:shadow-md ${
                stat.accent
                  ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-green-200"
                  : "bg-white border-slate-100 shadow-sm"
              }`}
            >
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle
                  className={`text-sm font-medium ${
                    stat.accent ? "text-primary-foreground/80" : "text-slate-500"
                  }`}
                >
                  {stat.title}
                </CardTitle>
                <div
                  className={`p-2.5 rounded-xl ${
                    stat.accent ? "bg-white/20 text-white" : "bg-slate-50 text-primary"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div
                  className={`text-3xl font-bold tracking-tight ${
                    stat.accent ? "text-white" : "text-slate-900"
                  }`}
                >
                  {stat.value}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="space-y-5">
        <div className="flex items-center gap-2 px-1">
          <Activity className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold text-slate-900">Clinic visits by type</h2>
        </div>
        <p className="text-xs text-slate-500 px-1 -mt-2">
          Bar shows each clinic&apos;s share of all recorded visits (done / total visits in system).
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {clinicReferrals.map((clinic, index) => {
            const Icon = clinic.icon;
            const percentage = getProgressPercentage(clinic.done, clinic.total);
            return (
              <Card
                key={index}
                className="shadow-sm border-slate-100 hover:border-slate-200 hover:shadow-md transition-all duration-200 group"
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                  <CardTitle className="text-sm font-medium text-slate-700 group-hover:text-primary transition-colors">
                    {clinic.title}
                  </CardTitle>
                  <div className="p-2 rounded-lg bg-green-50 text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold text-slate-900">{clinic.done}</span>
                    <span className="text-slate-400 text-sm font-medium">/ {clinic.total}</span>
                  </div>
                  <div className="space-y-1.5">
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

      <div className="space-y-5">
        <div className="flex items-center gap-2 px-1">
          <TestTube className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold text-slate-900">Lab samples by type</h2>
        </div>
        <p className="text-xs text-slate-500 px-1 -mt-2">
          Completed per type is estimated from global completion rate; bar shows share of each type among all lab tests.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {labNumbers.map((lab, index) => {
            const Icon = lab.icon;
            const percentage = lab.barPct;
            return (
              <Card
                key={index}
                className="shadow-sm border-slate-100 hover:border-slate-200 hover:shadow-md transition-all duration-200 group"
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                  <CardTitle className="text-sm font-medium text-slate-700 group-hover:text-primary transition-colors">
                    {lab.title}
                  </CardTitle>
                  <div className="p-2 rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold text-slate-900">{lab.done}</span>
                    <span className="text-slate-400 text-sm font-medium">/ {lab.total}</span>
                  </div>
                  <div className="space-y-1.5">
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
