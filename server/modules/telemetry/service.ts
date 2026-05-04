import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { User } from '../../models/User.js';
import { nowIso } from '../../utils/http.js';
import type { FormTelemetryOutcome } from '../../models/FormTelemetry.js';
import { FormTelemetryModel } from './model.js';

const ABANDON_AFTER_MS = 6 * 60 * 60 * 1000;
const VALID_CLOSE_OUTCOMES: ReadonlyArray<FormTelemetryOutcome> = [
  'submitted',
  'cancelled',
  'abandoned',
];

export type TelemetryActor = {
  id: string;
  email: string;
};

export type RecordOpenInput = {
  sessionId: string;
  formId: string;
  formLabel: string;
  actor: TelemetryActor;
  /** Optional ISO timestamp of when the form was actually opened on the client. Falls back to now. */
  openedAt?: string | null;
};

export type RecordCloseInput = {
  sessionId: string;
  outcome: FormTelemetryOutcome;
};

function toMillis(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : Date.now();
}

function sanitizeClientOpenedAt(raw: string | null | undefined): string {
  if (!raw) return nowIso();
  const t = Date.parse(raw);
  if (!Number.isFinite(t)) return nowIso();
  const now = Date.now();
  // Reject timestamps in the future or absurdly far in the past (24h cap).
  if (t > now + 60_000) return nowIso();
  if (t < now - 24 * 60 * 60 * 1000) return nowIso();
  return new Date(t).toISOString();
}

export async function recordFormOpen({
  sessionId,
  formId,
  formLabel,
  actor,
  openedAt,
}: RecordOpenInput) {
  let displayName: string | null = null;
  try {
    const u = await User.findByPk(actor.id);
    displayName = u?.displayName ?? null;
  } catch {
    /* ignore */
  }

  const existing = await FormTelemetryModel.findOne({ where: { sessionId } });
  if (existing) {
    return existing.toJSON();
  }

  const row = await FormTelemetryModel.create({
    id: randomUUID(),
    sessionId,
    formId,
    formLabel,
    userId: actor.id,
    userEmail: actor.email,
    userDisplayName: displayName,
    openedAt: sanitizeClientOpenedAt(openedAt),
    closedAt: null,
    durationMs: null,
    outcome: 'open',
  });

  return row.toJSON();
}

export async function recordFormClose({ sessionId, outcome }: RecordCloseInput) {
  const safeOutcome: FormTelemetryOutcome = VALID_CLOSE_OUTCOMES.includes(outcome)
    ? outcome
    : 'cancelled';

  const row = await FormTelemetryModel.findOne({ where: { sessionId } });
  if (!row) return null;
  if (row.outcome !== 'open') return row.toJSON();

  const closedAt = nowIso();
  const durationMs = Math.max(0, toMillis(closedAt) - toMillis(row.openedAt));

  await row.update({ closedAt, durationMs, outcome: safeOutcome });
  return row.toJSON();
}

export async function resetTelemetry(): Promise<number> {
  return FormTelemetryModel.destroy({ where: {}, truncate: true, restartIdentity: true });
}

async function sweepAbandoned() {
  const cutoffIso = new Date(Date.now() - ABANDON_AFTER_MS).toISOString();
  const stale = await FormTelemetryModel.findAll({
    where: {
      outcome: 'open',
      openedAt: { [Op.lt]: cutoffIso },
    },
  });
  if (stale.length === 0) return;
  await Promise.all(
    stale.map((row) => {
      const closedAtMs = toMillis(row.openedAt) + ABANDON_AFTER_MS;
      const closedAt = new Date(closedAtMs).toISOString();
      return row.update({
        closedAt,
        durationMs: ABANDON_AFTER_MS,
        outcome: 'abandoned',
      });
    }),
  );
}

export type TelemetryRange = {
  from: string | null;
  to: string | null;
};

function buildDateWhere({ from, to }: TelemetryRange) {
  const where: Record<string, unknown> = {};
  if (from || to) {
    const range: Record<symbol, string> = {};
    if (from) range[Op.gte] = from;
    if (to) range[Op.lte] = to;
    where.openedAt = range;
  }
  return where;
}

export type TelemetryAggregates = {
  totalOpens: number;
  totalSubmitted: number;
  totalCancelled: number;
  totalAbandoned: number;
  totalOpen: number;
  averageDurationMs: number;
  topFormId: string | null;
  topFormLabel: string | null;
  totalsByForm: Array<{ formId: string; formLabel: string; opens: number; totalDurationMs: number; avgDurationMs: number }>;
  totalsByUser: Array<{ userId: string; userEmail: string; userDisplayName: string | null; opens: number; totalDurationMs: number }>;
  outcomeBreakdown: Array<{ outcome: FormTelemetryOutcome; count: number }>;
  perFormPerUser: Array<{ formId: string; formLabel: string; userId: string; userDisplayName: string | null; userEmail: string; totalDurationMs: number }>;
};

export type TelemetryListResult = {
  rows: ReturnType<FormTelemetryModel['toJSON']>[];
  aggregates: TelemetryAggregates;
};

export async function listTelemetry(
  params: TelemetryRange & { limit?: number },
): Promise<TelemetryListResult> {
  await sweepAbandoned();

  const where = buildDateWhere(params);
  const limit = Math.min(2000, Math.max(1, params.limit ?? 500));

  const rows = await FormTelemetryModel.findAll({
    where,
    order: [['openedAt', 'DESC']],
    limit,
  });

  const data = rows.map((r) => r.toJSON()) as Array<{
    formId: string;
    formLabel: string;
    userId: string;
    userEmail: string;
    userDisplayName: string | null;
    durationMs: number | null;
    outcome: FormTelemetryOutcome;
    openedAt: string;
  }>;

  const formMap = new Map<
    string,
    { formId: string; formLabel: string; opens: number; totalDurationMs: number }
  >();
  const userMap = new Map<
    string,
    { userId: string; userEmail: string; userDisplayName: string | null; opens: number; totalDurationMs: number }
  >();
  const outcomeMap = new Map<FormTelemetryOutcome, number>();
  const pairMap = new Map<
    string,
    { formId: string; formLabel: string; userId: string; userDisplayName: string | null; userEmail: string; totalDurationMs: number }
  >();

  let totalDurationMs = 0;
  let durationCount = 0;

  for (const row of data) {
    const formEntry = formMap.get(row.formId) ?? {
      formId: row.formId,
      formLabel: row.formLabel,
      opens: 0,
      totalDurationMs: 0,
    };
    formEntry.opens += 1;
    if (typeof row.durationMs === 'number') {
      formEntry.totalDurationMs += row.durationMs;
      totalDurationMs += row.durationMs;
      durationCount += 1;
    }
    formMap.set(row.formId, formEntry);

    const userEntry = userMap.get(row.userId) ?? {
      userId: row.userId,
      userEmail: row.userEmail,
      userDisplayName: row.userDisplayName,
      opens: 0,
      totalDurationMs: 0,
    };
    userEntry.opens += 1;
    if (typeof row.durationMs === 'number') {
      userEntry.totalDurationMs += row.durationMs;
    }
    userMap.set(row.userId, userEntry);

    outcomeMap.set(row.outcome, (outcomeMap.get(row.outcome) ?? 0) + 1);

    const pairKey = `${row.formId}::${row.userId}`;
    const pairEntry = pairMap.get(pairKey) ?? {
      formId: row.formId,
      formLabel: row.formLabel,
      userId: row.userId,
      userDisplayName: row.userDisplayName,
      userEmail: row.userEmail,
      totalDurationMs: 0,
    };
    if (typeof row.durationMs === 'number') {
      pairEntry.totalDurationMs += row.durationMs;
    }
    pairMap.set(pairKey, pairEntry);
  }

  const totalsByForm = Array.from(formMap.values())
    .map((entry) => ({
      ...entry,
      avgDurationMs: entry.opens > 0 ? Math.round(entry.totalDurationMs / entry.opens) : 0,
    }))
    .sort((a, b) => b.opens - a.opens);

  const totalsByUser = Array.from(userMap.values()).sort(
    (a, b) => b.totalDurationMs - a.totalDurationMs,
  );

  const outcomeBreakdown: Array<{ outcome: FormTelemetryOutcome; count: number }> = [
    'submitted',
    'cancelled',
    'abandoned',
    'open',
  ].map((o) => ({
    outcome: o as FormTelemetryOutcome,
    count: outcomeMap.get(o as FormTelemetryOutcome) ?? 0,
  }));

  const top = totalsByForm[0];

  return {
    rows: data as TelemetryListResult['rows'],
    aggregates: {
      totalOpens: data.length,
      totalSubmitted: outcomeMap.get('submitted') ?? 0,
      totalCancelled: outcomeMap.get('cancelled') ?? 0,
      totalAbandoned: outcomeMap.get('abandoned') ?? 0,
      totalOpen: outcomeMap.get('open') ?? 0,
      averageDurationMs: durationCount > 0 ? Math.round(totalDurationMs / durationCount) : 0,
      topFormId: top?.formId ?? null,
      topFormLabel: top?.formLabel ?? null,
      totalsByForm,
      totalsByUser,
      outcomeBreakdown,
      perFormPerUser: Array.from(pairMap.values()),
    },
  };
}
