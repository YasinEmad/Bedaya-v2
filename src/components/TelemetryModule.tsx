import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui/alert-dialog";
import {
  queryKeys,
  useFormTelemetryQuery,
  type FormTelemetryOutcome,
  type FormTelemetryResponse,
  type FormTelemetryRow,
} from "../lib/queries";
import { apiFetch } from "../lib/api";
import { runWithToast } from "../lib/mutationFeedback";
import { formatLocalDateTime } from "../utils/dateTime";

type RangeKey = "today" | "7d" | "30d" | "all";

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string }> = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "all", label: "All time" },
];

function rangeToParams(range: RangeKey): { from: string | null; to: string | null } {
  if (range === "all") return { from: null, to: null };
  const now = new Date();
  const to = now.toISOString();
  if (range === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return { from: start.toISOString(), to };
  }
  const days = range === "7d" ? 7 : 30;
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: start.toISOString(), to };
}

function formatDurationMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms} ms`;
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return `${minutes}m ${seconds}s`;
  const hours = Math.floor(minutes / 60);
  const remMin = minutes % 60;
  return `${hours}h ${remMin}m`;
}

function userLabel(row: { userDisplayName: string | null; userEmail: string }) {
  return row.userDisplayName?.trim() || row.userEmail || "Unknown";
}

const OUTCOME_TONES: Record<FormTelemetryOutcome, string> = {
  submitted:
    "bg-emerald-50 !text-emerald-700 border-emerald-200 dark:bg-emerald-900/40 dark:!text-emerald-300 dark:border-emerald-700",
  cancelled:
    "bg-amber-50 !text-amber-700 border-amber-200 dark:bg-amber-900/40 dark:!text-amber-300 dark:border-amber-700",
  abandoned:
    "bg-rose-50 !text-rose-700 border-rose-200 dark:bg-rose-900/40 dark:!text-rose-300 dark:border-rose-700",
  open: "bg-sky-50 !text-sky-700 border-sky-200 dark:bg-sky-900/40 dark:!text-sky-300 dark:border-sky-700",
};

const OUTCOME_FILL: Record<FormTelemetryOutcome, string> = {
  submitted: "#10b981",
  cancelled: "#f59e0b",
  abandoned: "#f43f5e",
  open: "#0ea5e9",
};

const USER_PALETTE = [
  "#10b981",
  "#3b82f6",
  "#a855f7",
  "#f59e0b",
  "#f43f5e",
  "#06b6d4",
  "#84cc16",
  "#ec4899",
  "#0ea5e9",
  "#facc15",
  "#22c55e",
  "#8b5cf6",
];

function colorForIndex(idx: number) {
  return USER_PALETTE[idx % USER_PALETTE.length];
}

type FormUserStackedRow = {
  formId: string;
  formLabel: string;
  /** Each user's total minutes keyed by userId */
  [key: string]: string | number;
};

function buildFormUserStacked(
  data: FormTelemetryResponse,
): { rows: FormUserStackedRow[]; userKeys: Array<{ userId: string; label: string }> } {
  const userIds = new Set<string>();
  for (const pair of data.aggregates.perFormPerUser) {
    if (pair.totalDurationMs > 0) userIds.add(pair.userId);
  }
  const userKeys = Array.from(userIds).map((userId) => {
    const userMeta = data.aggregates.totalsByUser.find((u) => u.userId === userId);
    return { userId, label: userMeta ? userLabel(userMeta) : userId };
  });

  const rows: FormUserStackedRow[] = data.aggregates.totalsByForm.map((f) => {
    const row: FormUserStackedRow = {
      formId: f.formId,
      formLabel: f.formLabel,
    };
    for (const u of userKeys) {
      const pair = data.aggregates.perFormPerUser.find(
        (p) => p.formId === f.formId && p.userId === u.userId,
      );
      row[u.userId] = pair ? Math.round(pair.totalDurationMs / 1000 / 60 * 10) / 10 : 0; // minutes (1 decimal)
    }
    return row;
  });

  return { rows, userKeys };
}

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  /** Use smaller font for long text values like form names. */
  compact = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "default" | "good" | "warn" | "bad";
  compact?: boolean;
}) {
  const toneClass =
    tone === "good"
      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
      : tone === "warn"
        ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
        : tone === "bad"
          ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
          : "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300";
  const valueClass = compact
    ? "text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 leading-snug break-words line-clamp-2"
    : "text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 truncate";
  return (
    <Card className="border-slate-100 shadow-sm bg-white dark:bg-slate-900 dark:border-slate-800 overflow-hidden">
      <CardContent className="p-5 flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">{label}</p>
          <p className={valueClass} title={typeof value === "string" ? value : undefined}>
            {value}
          </p>
          {hint ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">{hint}</p>
          ) : null}
        </div>
        <div className={`p-3 rounded-xl ${toneClass} shrink-0`}>
          <Icon className="w-6 h-6" />
        </div>
      </CardContent>
    </Card>
  );
}

export function TelemetryModule() {
  const queryClient = useQueryClient();
  const [range, setRange] = useState<RangeKey>("7d");
  const [isResetting, setIsResetting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const params = useMemo(() => rangeToParams(range), [range]);
  const query = useFormTelemetryQuery({ from: params.from, to: params.to });
  const isLoading = query.isLoading;
  const data: FormTelemetryResponse | undefined = query.data?.data;

  const handleReset = async () => {
    setIsResetting(true);
    try {
      await runWithToast(
        async () => {
          const res = await apiFetch("/api/v1/telemetry/forms", { method: "DELETE" });
          if (!res.ok) {
            const body = (await res.json().catch(() => ({}))) as { message?: string };
            throw new Error(body.message || "Failed to reset telemetry");
          }
        },
        {
          loading: "Resetting telemetry...",
          success: "Telemetry cleared",
          error: (err) => (err instanceof Error ? err.message : "Failed to reset telemetry"),
        },
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.telemetry.all });
      setConfirmResetOpen(false);
    } catch {
      /* toast handled by helper */
    } finally {
      setIsResetting(false);
    }
  };

  const formsBarData = useMemo(() => {
    if (!data) return [];
    return data.aggregates.totalsByForm.map((f) => ({
      formId: f.formId,
      label: f.formLabel,
      opens: f.opens,
      avgDurationSec: Math.round(f.avgDurationMs / 1000),
    }));
  }, [data]);

  const stacked = useMemo(() => {
    if (!data) return { rows: [], userKeys: [] };
    return buildFormUserStacked(data);
  }, [data]);

  const outcomePieData = useMemo(() => {
    if (!data) return [];
    return data.aggregates.outcomeBreakdown
      .filter((o) => o.count > 0)
      .map((o) => ({
        name: o.outcome,
        value: o.count,
        fill: OUTCOME_FILL[o.outcome],
      }));
  }, [data]);

  const recentRows: FormTelemetryRow[] = data?.rows ?? [];
  const totalSubmitted = data?.aggregates.totalSubmitted ?? 0;
  const totalOpens = data?.aggregates.totalOpens ?? 0;
  const completionRate = totalOpens > 0 ? Math.round((totalSubmitted / totalOpens) * 100) : 0;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Form Telemetry
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            How long users spend in each form, and what happens when they leave it.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {RANGE_OPTIONS.map((opt) => (
            <Button
              key={opt.key}
              type="button"
              size="sm"
              variant={range === opt.key ? "default" : "outline"}
              onClick={() => setRange(opt.key)}
              className={
                range === opt.key
                  ? "bg-primary hover:bg-primary/90 text-white shadow-sm shadow-green-200"
                  : ""
              }
            >
              {opt.label}
            </Button>
          ))}
          <AlertDialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isResetting}
                className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-red-900/50 dark:hover:bg-red-950/40"
              >
                {isResetting ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4 mr-1.5" />
                )}
                Reset telemetry
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reset all telemetry?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently deletes every recorded form session for every user. The
                  charts and table will reset to empty. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isResetting}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    void handleReset();
                  }}
                  disabled={isResetting}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  {isResetting ? "Resetting..." : "Yes, reset"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {isLoading && !data ? (
        <div className="flex items-center justify-center p-16 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-5 h-5 mr-2 animate-spin" />
          Loading telemetry...
        </div>
      ) : !data || data.rows.length === 0 ? (
        <Card className="border-slate-100 shadow-sm bg-white dark:bg-slate-900 dark:border-slate-800">
          <CardContent className="p-10 text-center text-slate-500 dark:text-slate-400">
            No form sessions recorded for this date range yet.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Total form sessions"
              value={data.aggregates.totalOpens}
              hint={`${data.aggregates.totalsByUser.length} unique users`}
              icon={Activity}
              tone="default"
            />
            <KpiCard
              label="Submitted"
              value={`${data.aggregates.totalSubmitted}`}
              hint={`Completion rate ${completionRate}%`}
              icon={CheckCircle2}
              tone="good"
            />
            <KpiCard
              label="Avg. time per session"
              value={formatDurationMs(data.aggregates.averageDurationMs)}
              hint={`${formsBarData.length} distinct forms used`}
              icon={Clock}
              tone="warn"
            />
            <KpiCard
              label="Top form"
              value={data.aggregates.topFormLabel ?? "—"}
              hint={
                data.aggregates.topFormId
                  ? `${data.aggregates.totalsByForm[0]?.opens ?? 0} opens`
                  : "No opens yet"
              }
              icon={TrendingUp}
              tone="default"
              compact
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="border-slate-100 shadow-sm bg-white dark:bg-slate-900 dark:border-slate-800 lg:col-span-2">
              <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-base">Opens per form</CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={formsBarData}
                      margin={{ top: 16, right: 16, left: 0, bottom: 60 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="label"
                        interval={0}
                        angle={-25}
                        textAnchor="end"
                        height={70}
                        tick={{ fontSize: 11, fill: "#64748b" }}
                      />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                      <Tooltip
                        cursor={{ fill: "rgba(148, 163, 184, 0.15)" }}
                        contentStyle={{
                          borderRadius: 8,
                          border: "1px solid #e2e8f0",
                          fontSize: 12,
                        }}
                        formatter={(value: number, name: string) => {
                          if (name === "opens") return [value, "Opens"];
                          if (name === "avgDurationSec")
                            return [formatDurationMs(value * 1000), "Avg time"];
                          return [value, name];
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="opens" name="Opens" fill="#22c55e" radius={[6, 6, 0, 0]} />
                      <Bar
                        dataKey="avgDurationSec"
                        name="Avg seconds"
                        fill="#0ea5e9"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-100 shadow-sm bg-white dark:bg-slate-900 dark:border-slate-800">
              <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-base">Outcomes</CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip
                        contentStyle={{
                          borderRadius: 8,
                          border: "1px solid #e2e8f0",
                          fontSize: 12,
                        }}
                      />
                      <Legend
                        verticalAlign="bottom"
                        wrapperStyle={{ fontSize: 12, textTransform: "capitalize" }}
                      />
                      <Pie
                        data={outcomePieData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={88}
                        paddingAngle={2}
                      >
                        {outcomePieData.map((slice) => (
                          <Cell key={slice.name} fill={slice.fill} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {data.aggregates.outcomeBreakdown.map((o) => (
                    <div
                      key={o.outcome}
                      className="flex items-center justify-between rounded-md border border-slate-100 dark:border-slate-800 px-2 py-1.5"
                    >
                      <span className="text-xs capitalize text-slate-600 dark:text-slate-300">
                        {o.outcome}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {o.count}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-100 shadow-sm bg-white dark:bg-slate-900 dark:border-slate-800">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800">
              <CardTitle className="text-base">Time spent per form, by user</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Stacked bars show how each user contributes to total time on every form (minutes).
              </p>
            </CardHeader>
            <CardContent className="p-4">
              {stacked.userKeys.length === 0 || stacked.rows.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 p-6 text-center">
                  No completed sessions yet.
                </p>
              ) : (
                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stacked.rows}
                      margin={{ top: 16, right: 16, left: 0, bottom: 60 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis
                        dataKey="formLabel"
                        interval={0}
                        angle={-25}
                        textAnchor="end"
                        height={70}
                        tick={{ fontSize: 11, fill: "#64748b" }}
                      />
                      <YAxis tick={{ fontSize: 11, fill: "#64748b" }} unit="m" />
                      <Tooltip
                        cursor={{ fill: "rgba(148, 163, 184, 0.15)" }}
                        contentStyle={{
                          borderRadius: 8,
                          border: "1px solid #e2e8f0",
                          fontSize: 12,
                        }}
                        formatter={(value: number, name: string) => {
                          const userMeta = stacked.userKeys.find((u) => u.userId === name);
                          return [`${value} min`, userMeta ? userMeta.label : name];
                        }}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: 12 }}
                        formatter={(value: string) => {
                          const userMeta = stacked.userKeys.find((u) => u.userId === value);
                          return userMeta ? userMeta.label : value;
                        }}
                      />
                      {stacked.userKeys.map((u, idx) => (
                        <Bar
                          key={u.userId}
                          dataKey={u.userId}
                          stackId="time"
                          fill={colorForIndex(idx)}
                          radius={[idx === stacked.userKeys.length - 1 ? 6 : 0, idx === stacked.userKeys.length - 1 ? 6 : 0, 0, 0]}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="border-slate-100 shadow-sm bg-white dark:bg-slate-900 dark:border-slate-800">
              <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-base">Top users by time spent</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {data.aggregates.totalsByUser.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 p-6 text-center">
                    No users yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.aggregates.totalsByUser.slice(0, 8).map((u, idx) => (
                      <li
                        key={u.userId}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: colorForIndex(idx) }}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {userLabel(u)}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {u.userEmail}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {formatDurationMs(u.totalDurationMs)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {u.opens} session{u.opens === 1 ? "" : "s"}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-100 shadow-sm bg-white dark:bg-slate-900 dark:border-slate-800">
              <CardHeader className="border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-base">Form leaderboard</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {data.aggregates.totalsByForm.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 p-6 text-center">
                    No forms yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.aggregates.totalsByForm.slice(0, 8).map((f) => (
                      <li
                        key={f.formId}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {f.formLabel}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                            {f.formId}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {f.opens} opens
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            avg {formatDurationMs(f.avgDurationMs)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-100 shadow-sm bg-white dark:bg-slate-900 dark:border-slate-800 overflow-hidden">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800 flex flex-row items-center justify-between">
              <CardTitle className="text-base">Recent sessions</CardTitle>
              <Badge variant="outline" className="text-xs">
                {recentRows.length} record{recentRows.length === 1 ? "" : "s"}
              </Badge>
            </CardHeader>
            <CardContent className="p-0">
              <div className="max-h-[60vh] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-700">
                    <tr className="text-left text-slate-600 dark:text-slate-300">
                      <th className="px-4 py-3 font-medium">Form</th>
                      <th className="px-4 py-3 font-medium w-48">User</th>
                      <th className="px-4 py-3 font-medium w-44">Opened</th>
                      <th className="px-4 py-3 font-medium w-44">Closed</th>
                      <th className="px-4 py-3 font-medium w-24">Duration</th>
                      <th className="px-4 py-3 font-medium w-28">Outcome</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentRows.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-slate-100 dark:border-slate-800 align-top"
                      >
                        <td className="px-4 py-3">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {row.formLabel}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {row.formId}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-sm text-slate-900 dark:text-slate-100 truncate">
                            {userLabel(row)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {row.userEmail}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatLocalDateTime(row.openedAt)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {row.closedAt ? formatLocalDateTime(row.closedAt) : "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {formatDurationMs(row.durationMs)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className={`uppercase text-[10px] ${OUTCOME_TONES[row.outcome]}`}
                          >
                            {row.outcome === "abandoned" ? (
                              <span className="inline-flex items-center gap-1">
                                <XCircle className="w-3 h-3" />
                                {row.outcome}
                              </span>
                            ) : (
                              row.outcome
                            )}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
