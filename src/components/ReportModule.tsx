import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { FileOutput, Loader2, PanelTop } from "lucide-react";
import { Button } from "@ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Input } from "@ui/input";
import { apiFetchJson } from "../lib/api";
import { useAuthSession } from "../lib/auth";
import { queryKeys, useReportConfigQuery, useReportSummaryQuery } from "../lib/queries";
import type { ReportClinicSectionKey, ReportLabSectionKey } from "../lib/types/domain";

const ExportBuilder = lazy(() =>
  import("./ExportBuilder").then((m) => ({ default: m.ExportBuilder })),
);

type DayFilter = "all" | "today" | "day-1" | "day-2" | "day-3" | "day-4" | "day-5" | "day-6" | "day-7";

const DAY_FILTERS: Array<{ key: DayFilter; label: string }> = [
  { key: "all", label: "All Days" },
  { key: "today", label: "Today" },
  { key: "day-1", label: "Day 1" },
  { key: "day-2", label: "Day 2" },
  { key: "day-3", label: "Day 3" },
  { key: "day-4", label: "Day 4" },
  { key: "day-5", label: "Day 5" },
  { key: "day-6", label: "Day 6" },
  { key: "day-7", label: "Day 7" },
];

const LAB_ORDER: ReportLabSectionKey[] = ["blood", "stool", "urine", "albuminCreat"];
const CLINIC_ORDER: ReportClinicSectionKey[] = [
  "internal-medicine",
  "orthopedics",
  "ophthalmology",
  "obstetrics-gynecology",
  "dermatology",
  "dental",
  "cardiology",
  "surgery",
  "ent",
  "pediatrics-clinic",
  "family-medicine",
];

function normalizeDate(input: Date): Date {
  const date = new Date(input);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return normalizeDate(next);
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseDayNumber(filter: DayFilter): number | null {
  if (!filter.startsWith("day-")) return null;
  const value = Number(filter.slice(4));
  if (!Number.isFinite(value) || value < 1 || value > 7) return null;
  return value;
}

function clampDate(value: Date, min: Date, max: Date): Date {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function formatDisplayDate(value: string | null): string {
  if (!value) return "Not set";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString();
}

function StatCell({ title, leftLabel, rightLabel, leftValue, rightValue }: {
  title: string;
  leftLabel: string;
  rightLabel: string;
  leftValue: number;
  rightValue: number;
}) {
  return (
    <Card className="bg-background/80 border-border shadow-sm gap-0">
      <CardHeader className="px-3 pt-3 pb-2">
        <CardTitle className="text-lg text-center text-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-3 pb-3 pt-0 grid grid-cols-2 gap-4 [&:last-child]:pb-3">
        <div className="text-center">
          <div className="text-4xl font-bold text-primary">{leftValue}</div>
          <div className="text-sm text-muted-foreground">{leftLabel}</div>
        </div>
        <div className="text-center">
          <div className="text-4xl font-bold text-primary">{rightValue}</div>
          <div className="text-sm text-muted-foreground">{rightLabel}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function SearchableCountTable({
  value,
  onChange,
  placeholder,
  rows,
  emptyMessage,
  compact = false,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  rows: Array<{ name: string; left: number; right: number }>;
  emptyMessage: string;
  compact?: boolean;
}) {
  const filtered = useMemo(() => {
    const term = value.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) => row.name.toLowerCase().includes(term));
  }, [rows, value]);

  return (
    <div className={compact ? "space-y-0.5" : "space-y-2"}>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={compact ? "h-8 px-2 text-xs" : undefined}
      />
      <div className="border border-border rounded-md overflow-hidden">
        <div className="max-h-40 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60">
              <tr>
                <th
                  className={`sticky top-0 z-10 bg-muted/90 backdrop-blur text-left font-semibold ${
                    compact ? "px-3 py-2" : "px-3 py-2"
                  }`}
                >
                  Name
                </th>
                <th
                  className={`sticky top-0 z-10 bg-muted/90 backdrop-blur text-right font-semibold ${
                    compact ? "px-3 py-2" : "px-3 py-2"
                  }`}
                >
                  Adults
                </th>
                <th
                  className={`sticky top-0 z-10 bg-muted/90 backdrop-blur text-right font-semibold ${
                    compact ? "px-3 py-2" : "px-3 py-2"
                  }`}
                >
                  Pediatrics
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className={compact ? "px-3 py-2.5 text-center text-muted-foreground" : "px-3 py-3 text-center text-muted-foreground"}>
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.name} className="border-t border-border">
                    <td className={compact ? "px-3 py-2" : "px-3 py-2"}>{row.name}</td>
                    <td className={compact ? "px-3 py-2 text-right" : "px-3 py-2 text-right"}>{row.left}</td>
                    <td className={compact ? "px-3 py-2 text-right" : "px-3 py-2 text-right"}>{row.right}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ReportModule() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthSession();
  const [selectedFilter, setSelectedFilter] = useState<DayFilter>("all");
  const [convoyStartDraft, setConvoyStartDraft] = useState("");
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configFeedback, setConfigFeedback] = useState<string | null>(null);
  const [labsSearch, setLabsSearch] = useState<Record<ReportLabSectionKey, string>>({
    blood: "",
    stool: "",
    urine: "",
    albuminCreat: "",
  });
  const [clinicsSearch, setClinicsSearch] = useState<Record<ReportClinicSectionKey, string>>({
    "internal-medicine": "",
    orthopedics: "",
    ophthalmology: "",
    "obstetrics-gynecology": "",
    dermatology: "",
    dental: "",
    cardiology: "",
    surgery: "",
    ent: "",
    "pediatrics-clinic": "",
    "family-medicine": "",
  });
  const [pharmacySearch, setPharmacySearch] = useState("");
  const [exportOpen, setExportOpen] = useState(false);

  const configQuery = useReportConfigQuery();
  useEffect(() => {
    setConvoyStartDraft(configQuery.data?.data.convoyStartDate ?? "");
  }, [configQuery.data?.data.convoyStartDate]);
  const convoyStartDate = useMemo(() => {
    const configured = configQuery.data?.data.convoyStartDate;
    if (!configured) return normalizeDate(addDays(new Date(), -6));
    const parsed = normalizeDate(new Date(configured));
    if (Number.isNaN(parsed.getTime())) return normalizeDate(addDays(new Date(), -6));
    return parsed;
  }, [configQuery.data?.data.convoyStartDate]);

  const dayDates = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(convoyStartDate, index)),
    [convoyStartDate],
  );
  const todayWithinConvoy = useMemo(
    () => clampDate(normalizeDate(new Date()), dayDates[0], dayDates[6]),
    [dayDates],
  );

  const selectedRange = useMemo(() => {
    if (selectedFilter === "all") {
      return { from: formatDate(dayDates[0]), to: formatDate(dayDates[6]) };
    }
    if (selectedFilter === "today") {
      const today = formatDate(todayWithinConvoy);
      return { from: today, to: today };
    }
    const dayNumber = parseDayNumber(selectedFilter);
    if (!dayNumber) {
      return { from: formatDate(dayDates[0]), to: formatDate(dayDates[6]) };
    }
    const target = formatDate(dayDates[dayNumber - 1]);
    return { from: target, to: target };
  }, [dayDates, selectedFilter, todayWithinConvoy]);

  const summaryQuery = useReportSummaryQuery({
    from: selectedRange.from,
    to: selectedRange.to,
    enabled: Boolean(selectedRange.from && selectedRange.to),
  });

  const summary = summaryQuery.data?.data;
  const loading = configQuery.isLoading || summaryQuery.isLoading;
  const selectedLabel = DAY_FILTERS.find((item) => item.key === selectedFilter)?.label ?? "All Days";

  const filteredPharmacyRows = useMemo(() => {
    const rows = summary?.pharmacyReport.treatments.rows ?? [];
    const term = pharmacySearch.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) => row.name.toLowerCase().includes(term));
  }, [pharmacySearch, summary?.pharmacyReport.treatments.rows]);

  const saveConvoyStartDate = async () => {
    if (!convoyStartDraft) return;
    setIsSavingConfig(true);
    setConfigFeedback(null);
    try {
      await apiFetchJson<{ success: boolean; data: { convoyStartDate: string | null } }>(
        "/api/v1/report/config",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ convoyStartDate: convoyStartDraft }),
        },
      );
      await queryClient.invalidateQueries({ queryKey: queryKeys.report.config });
      await queryClient.invalidateQueries({ queryKey: queryKeys.report.all });
      setConfigFeedback("Day 1 updated.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update Day 1.";
      setConfigFeedback(message);
    } finally {
      setIsSavingConfig(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="outline" className="gap-2" onClick={() => navigate("/")}>
          <PanelTop className="w-4 h-4" />
          Panel
        </Button>
        {user?.isAdmin ? (
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => setExportOpen(true)}
            title="Open the custom export builder"
          >
            <FileOutput className="w-4 h-4" />
            Export
          </Button>
        ) : null}
      </div>

      {user?.isAdmin && exportOpen ? (
        <Suspense fallback={null}>
          <ExportBuilder open={exportOpen} onOpenChange={setExportOpen} />
        </Suspense>
      ) : null}

      <div className="text-center">
        <h1 className="text-4xl font-bold text-primary">Bedaya Medical Convoy</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Day 1: {formatDisplayDate(configQuery.data?.data.convoyStartDate ?? null)} | Filter: {selectedLabel}
        </p>
      </div>

      {user?.isAdmin ? (
        <Card className="border-border bg-background/70">
          <CardContent className="pt-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
              <div className="w-full md:max-w-xs">
                <label className="text-sm font-medium text-foreground">Set Day 1 (Admin)</label>
                <Input
                  type="date"
                  value={convoyStartDraft}
                  onChange={(e) => setConvoyStartDraft(e.target.value)}
                  className="mt-1"
                />
              </div>
              <Button
                type="button"
                onClick={() => void saveConvoyStartDate()}
                disabled={!convoyStartDraft || isSavingConfig}
              >
                {isSavingConfig ? "Saving..." : "Save Day 1"}
              </Button>
            </div>
            {configFeedback ? (
              <p className="mt-2 text-sm text-muted-foreground">{configFeedback}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-wrap justify-center gap-2">
        {DAY_FILTERS.map((item) => (
          <Button
            key={item.key}
            type="button"
            variant={selectedFilter === item.key ? "default" : "outline"}
            className="rounded-full"
            onClick={() => setSelectedFilter(item.key)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading live report...
        </div>
      ) : summary ? (
        <>
          <Card className="bg-emerald-50/50 dark:bg-emerald-900/10 border-emerald-100 dark:border-emerald-900/40 gap-0">
            <CardHeader className="px-4 pt-4 pb-2">
              <CardTitle className="text-2xl text-foreground">Checkup Report</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 pt-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 [&:last-child]:pb-4">
              <StatCell
                title="Checks"
                leftLabel="adults"
                rightLabel="pediatrics"
                leftValue={summary.checkupReport.checks.adults}
                rightValue={summary.checkupReport.checks.pediatrics}
              />
              <StatCell
                title="Screening"
                leftLabel="adults"
                rightLabel="pediatrics"
                leftValue={summary.checkupReport.screening.adults}
                rightValue={summary.checkupReport.screening.pediatrics}
              />
              <StatCell
                title="Follow Ups"
                leftLabel="adults"
                rightLabel="pediatrics"
                leftValue={summary.checkupReport.followUps.adults}
                rightValue={summary.checkupReport.followUps.pediatrics}
              />
              <StatCell
                title="Labs"
                leftLabel="IN"
                rightLabel="OUT"
                leftValue={summary.checkupReport.labs.in}
                rightValue={summary.checkupReport.labs.out}
              />
            </CardContent>
          </Card>

          <Card className="gap-0">
            <CardHeader className="px-4 pt-4 pb-2">
              <CardTitle className="text-2xl">Labs Report</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 pt-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 [&:last-child]:pb-4">
              {LAB_ORDER.map((key) => {
                const section = summary.labsReport.sections[key];
                const term = labsSearch[key].trim().toLowerCase();
                const rows = section.analysisCounts.filter((row) =>
                  row.analysis.toLowerCase().includes(term),
                );
                return (
                  <Card key={key} className="border border-border bg-background/70 gap-0">
                    <CardHeader className="px-3 pt-3 pb-1">
                      <CardTitle className="text-center">{section.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 pb-3 pt-0.5 space-y-2 [&:last-child]:pb-3">
                      <div className="rounded-md border border-border p-3 text-sm bg-muted/20">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <div className="text-muted-foreground">
                              🧓 Adults: <span className="font-bold text-foreground">{section.counts.adults}</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">
                              👶 Pediatrics:{" "}
                              <span className="font-bold text-foreground">{section.counts.pediatrics}</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">
                              👩‍🦽‍➡️ IN: <span className="font-bold text-foreground">{section.counts.in}</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-muted-foreground">
                              👩‍🦽 OUT: <span className="font-bold text-foreground">{section.counts.out}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <Input
                        value={labsSearch[key]}
                        onChange={(e) => setLabsSearch((prev) => ({ ...prev, [key]: e.target.value }))}
                        placeholder="Search Analysis..."
                      />
                      <div className="border border-border rounded-md overflow-hidden">
                        <table className="w-full text-sm">
                          <thead className="bg-muted/60">
                            <tr>
                              <th className="text-left px-3 py-2 font-semibold">Analysis</th>
                              <th className="text-right px-3 py-2 font-semibold">Count</th>
                            </tr>
                          </thead>
                        </table>
                        <div className="max-h-40 overflow-y-auto">
                          <table className="w-full text-sm">
                            <tbody>
                              {rows.length === 0 ? (
                                <tr>
                                  <td className="px-3 py-3 text-center text-muted-foreground" colSpan={2}>
                                    No results found.
                                  </td>
                                </tr>
                              ) : (
                                rows.map((row) => (
                                  <tr key={row.analysis} className="border-t border-border">
                                    <td className="px-3 py-2">{row.analysis}</td>
                                    <td className="px-3 py-2 text-right">{row.count}</td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </CardContent>
          </Card>

          <Card className="gap-0">
            <CardHeader className="px-4 pt-4 pb-2">
              <CardTitle className="text-2xl">Clinics Report</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 pt-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 [&:last-child]:pb-4">
              {CLINIC_ORDER.map((key) => {
                const section = summary.clinicsReport.sections[key];
                return (
                  <Card key={key} className="border border-border bg-background/70 gap-0">
                    <CardHeader className="px-3 py-1.5 pb-0">
                      <CardTitle className="text-center">{section.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 pb-1.5 pt-0.5 space-y-0.5 [&:last-child]:px-3 [&:last-child]:pb-1.5 [&:last-child]:pt-0.5">
                      <div className="rounded-md border border-border p-1 text-sm bg-muted/20">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="text-muted-foreground">
                            🧓 Adults: <span className="font-bold text-foreground">{section.adults}</span>
                          </div>
                          <div className="text-muted-foreground">
                            👶 Pediatrics:{" "}
                            <span className="font-bold text-foreground">{section.pediatrics}</span>
                          </div>
                          <div className="text-muted-foreground col-span-2">
                            🕵️‍♂️ Referrals:{" "}
                            <span className="font-bold text-foreground">{section.referrals}</span>
                          </div>
                        </div>
                      </div>
                      <SearchableCountTable
                        value={clinicsSearch[key]}
                        onChange={(next) => setClinicsSearch((prev) => ({ ...prev, [key]: next }))}
                        placeholder="Search Name..."
                        rows={section.names.map((item) => ({
                          name: item.name,
                          left: item.adults,
                          right: item.pediatrics,
                        }))}
                        emptyMessage="No results found."
                        compact
                      />
                    </CardContent>
                  </Card>
                );
              })}
            </CardContent>
          </Card>

          <Card className="gap-0">
            <CardHeader className="px-4 pt-4 pb-2">
              <CardTitle className="text-2xl text-center">Pharmacy</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4 pt-0 space-y-3 [&:last-child]:pb-4">
              <Card className="border border-border bg-background/70 gap-0">
                <CardHeader className="px-3 pt-3 pb-1">
                  <CardTitle className="text-center">Treatments</CardTitle>
                </CardHeader>
                <CardContent className="px-3 pb-3 pt-0.5 space-y-3 [&:last-child]:pb-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-md border border-border p-3">
                      <div className="text-muted-foreground">Total Patients</div>
                      <div className="text-xl font-bold">
                        {summary.pharmacyReport.treatments.totalPatients}
                      </div>
                    </div>
                    <div className="rounded-md border border-border p-3">
                      <div className="text-muted-foreground">Pills Given</div>
                      <div className="text-xl font-bold">{summary.pharmacyReport.treatments.pillsGiven}</div>
                    </div>
                  </div>
                  <Input
                    value={pharmacySearch}
                    onChange={(e) => setPharmacySearch(e.target.value)}
                    placeholder="Search Name..."
                  />
                  <div className="border border-border rounded-md overflow-hidden">
                    <div className="max-h-40 overflow-y-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/60">
                          <tr>
                            <th className="sticky top-0 z-10 bg-muted/90 backdrop-blur text-left px-3 py-2 font-semibold">
                              Name
                            </th>
                            <th className="sticky top-0 z-10 bg-muted/90 backdrop-blur text-right px-3 py-2 font-semibold">
                              Boxes
                            </th>
                            <th className="sticky top-0 z-10 bg-muted/90 backdrop-blur text-right px-3 py-2 font-semibold">
                              Strips
                            </th>
                            <th className="sticky top-0 z-10 bg-muted/90 backdrop-blur text-right px-3 py-2 font-semibold">
                              Pills
                            </th>
                            <th className="sticky top-0 z-10 bg-muted/90 backdrop-blur text-right px-3 py-2 font-semibold">
                              Required
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredPharmacyRows.length === 0 ? (
                            <tr>
                              <td className="px-3 py-3 text-center text-muted-foreground" colSpan={5}>
                                No results found.
                              </td>
                            </tr>
                          ) : (
                            filteredPharmacyRows.map((row) => (
                              <tr key={row.name} className="border-t border-border">
                                <td className="px-3 py-2">{row.name}</td>
                                <td className="px-3 py-2 text-right">{row.boxes}</td>
                                <td className="px-3 py-2 text-right">{row.strips}</td>
                                <td className="px-3 py-2 text-right">{row.pills}</td>
                                <td className="px-3 py-2 text-right">{row.required}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="rounded-md border border-red-200 bg-red-50 text-red-700 p-4 dark:bg-red-950/30 dark:border-red-900/50 dark:text-red-200">
          Failed to load report data.
        </div>
      )}
    </div>
  );
}
