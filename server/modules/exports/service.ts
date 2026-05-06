import { Op } from 'sequelize';
import { randomUUID } from 'node:crypto';
import { CommonItem } from '../../models/CommonItem.js';
import { ExportPreset } from '../../models/ExportPreset.js';
import { ENTITY_DESCRIPTORS, getModelForEntity, type EntityKey } from './schema.js';

const REPORT_CONFIG_CATEGORY = 'reportConfig';
const CONVOY_START_PREFIX = 'convoyStartDate:';

/* -------------------------------------------------------------------------- */
/*                                 Definition                                 */
/* -------------------------------------------------------------------------- */

export type FilterOp =
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between'
  | 'in'
  | 'notIn'
  | 'isEmpty'
  | 'isNotEmpty'
  | 'isTrue'
  | 'isFalse'
  | 'dateOn'
  | 'dateBefore'
  | 'dateAfter'
  | 'dateBetween';

export type FilterRule = {
  kind: 'rule';
  /** "primary" or a join key registered on the primary entity. */
  source: string;
  path: string;
  op: FilterOp;
  value?: unknown;
  /** Used by between / in / dateBetween. */
  values?: unknown[];
};

export type FilterGroup = {
  kind: 'group';
  logic: 'AND' | 'OR';
  rules: Array<FilterRule | FilterGroup>;
};

export type ExportColumn = {
  /** "primary" or a registered join key. */
  source: string;
  path: string;
  /** Column header in the export. Defaults to the field's path. */
  label: string;
};

export type ExportSort = {
  source: string;
  path: string;
  direction: 'asc' | 'desc';
};

export type ConvoyDayRange =
  /** No date filter at all. */
  | { mode: 'all' }
  /** Today (uses current date). */
  | { mode: 'today' }
  /** Custom date range (inclusive, YYYY-MM-DD or ISO accepted; only date portion used). */
  | { mode: 'custom'; from?: string | null; to?: string | null }
  /** Single convoy day relative to convoyStartDate (1..N). */
  | { mode: 'convoyDay'; day: number }
  /** Multiple discrete convoy days (e.g. days [1,3,5]). */
  | { mode: 'convoyDays'; days: number[] };

export type ExportDefinition = {
  primaryEntity: EntityKey;
  /** Joined related entities. The key is the relationship key declared on the schema. */
  joins?: Array<{ relationship: string; alias?: string }>;
  /** Columns to include in the output. If empty, the engine returns the full row. */
  columns?: ExportColumn[];
  filters?: FilterGroup;
  /** Date filter applied to the primary entity's `defaultDateField` (or override). */
  range?: ConvoyDayRange;
  /** Override the date field for range filtering (e.g. clinic visits → data.visitDate). */
  rangeField?: string;
  sort?: ExportSort[];
  /** Hard cap on returned rows. */
  limit?: number;
};

/* -------------------------------------------------------------------------- */
/*                            Helpers (path / value)                          */
/* -------------------------------------------------------------------------- */

export function getByPath(source: unknown, path: string): unknown {
  if (source == null) return undefined;
  if (!path) return source;
  const parts = path.split('.');
  let cursor: any = source;
  for (const part of parts) {
    if (cursor == null) return undefined;
    if (typeof cursor !== 'object') return undefined;
    cursor = cursor[part];
  }
  return cursor;
}

function toPlain<T>(row: T): Record<string, unknown> {
  const r: any = row as any;
  if (r && typeof r.get === 'function') {
    return r.get({ plain: true }) as Record<string, unknown>;
  }
  return r as Record<string, unknown>;
}

function normalizeDateOnly(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = String(input).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return s;
}

function todayDateOnly(): string {
  return new Date().toISOString().slice(0, 10);
}

function shiftDate(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function loadConvoyStartDate(): Promise<string | null> {
  const row = await CommonItem.findOne({
    where: {
      category: REPORT_CONFIG_CATEGORY,
      value: { [Op.like]: `${CONVOY_START_PREFIX}%` },
    },
    order: [['createdAt', 'DESC']],
  });
  if (!row) return null;
  const raw = String(row.value).slice(CONVOY_START_PREFIX.length);
  return normalizeDateOnly(raw);
}

/** Resolve the user-facing range into concrete YYYY-MM-DD windows (a list of inclusive ranges). */
async function resolveRangeToWindows(range: ConvoyDayRange | undefined): Promise<Array<{ from: string; to: string }> | null> {
  if (!range || range.mode === 'all') return null;
  if (range.mode === 'today') {
    const t = todayDateOnly();
    return [{ from: t, to: t }];
  }
  if (range.mode === 'custom') {
    const from = normalizeDateOnly(range.from ?? null);
    const to = normalizeDateOnly(range.to ?? null);
    if (!from && !to) return null;
    return [{ from: from ?? '0000-01-01', to: to ?? '9999-12-31' }];
  }
  if (range.mode === 'convoyDay') {
    const start = await loadConvoyStartDate();
    if (!start) return null;
    const day = Number(range.day);
    if (!Number.isFinite(day) || day < 1) return null;
    const target = shiftDate(start, day - 1);
    return [{ from: target, to: target }];
  }
  if (range.mode === 'convoyDays') {
    const start = await loadConvoyStartDate();
    if (!start) return null;
    const days = (range.days || []).filter((d) => Number.isFinite(d) && d >= 1);
    if (days.length === 0) return null;
    return days.map((d) => {
      const target = shiftDate(start, d - 1);
      return { from: target, to: target };
    });
  }
  return null;
}

function isInWindows(value: string | null, windows: Array<{ from: string; to: string }> | null): boolean {
  if (!windows) return true;
  if (!value) return false;
  return windows.some((w) => value >= w.from && value <= w.to);
}

/* -------------------------------------------------------------------------- */
/*                                  Operators                                 */
/* -------------------------------------------------------------------------- */

function asNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function asString(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

function isEmptyValue(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim().length === 0;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') return Object.keys(v as Record<string, unknown>).length === 0;
  return false;
}

function valueAsBoolean(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const s = v.toLowerCase().trim();
    if (s === 'true' || s === '1' || s === 'yes' || s === 'y') return true;
    if (s === 'false' || s === '0' || s === 'no' || s === 'n' || s === '') return false;
    return s.length > 0;
  }
  return Boolean(v);
}

function valuesArray(rule: FilterRule): unknown[] {
  if (Array.isArray(rule.values)) return rule.values;
  if (Array.isArray(rule.value)) return rule.value as unknown[];
  if (typeof rule.value === 'string') {
    return rule.value
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return rule.value !== undefined ? [rule.value] : [];
}

function matchRule(actual: unknown, rule: FilterRule): boolean {
  switch (rule.op) {
    case 'isEmpty':
      return isEmptyValue(actual);
    case 'isNotEmpty':
      return !isEmptyValue(actual);
    case 'isTrue':
      return valueAsBoolean(actual);
    case 'isFalse':
      return !valueAsBoolean(actual);
    case 'equals':
      return asString(actual).toLowerCase() === asString(rule.value).toLowerCase();
    case 'notEquals':
      return asString(actual).toLowerCase() !== asString(rule.value).toLowerCase();
    case 'contains':
      return asString(actual).toLowerCase().includes(asString(rule.value).toLowerCase());
    case 'notContains':
      return !asString(actual).toLowerCase().includes(asString(rule.value).toLowerCase());
    case 'startsWith':
      return asString(actual).toLowerCase().startsWith(asString(rule.value).toLowerCase());
    case 'endsWith':
      return asString(actual).toLowerCase().endsWith(asString(rule.value).toLowerCase());
    case 'gt': {
      const a = asNumber(actual);
      const b = asNumber(rule.value);
      return a !== null && b !== null && a > b;
    }
    case 'gte': {
      const a = asNumber(actual);
      const b = asNumber(rule.value);
      return a !== null && b !== null && a >= b;
    }
    case 'lt': {
      const a = asNumber(actual);
      const b = asNumber(rule.value);
      return a !== null && b !== null && a < b;
    }
    case 'lte': {
      const a = asNumber(actual);
      const b = asNumber(rule.value);
      return a !== null && b !== null && a <= b;
    }
    case 'between': {
      const arr = valuesArray(rule);
      const a = asNumber(actual);
      const lo = asNumber(arr[0]);
      const hi = asNumber(arr[1]);
      if (a === null || lo === null || hi === null) return false;
      return a >= lo && a <= hi;
    }
    case 'in': {
      const arr = valuesArray(rule).map((v) => asString(v).toLowerCase());
      if (Array.isArray(actual)) {
        return actual.some((v) => arr.includes(asString(v).toLowerCase()));
      }
      return arr.includes(asString(actual).toLowerCase());
    }
    case 'notIn': {
      const arr = valuesArray(rule).map((v) => asString(v).toLowerCase());
      if (Array.isArray(actual)) {
        return !actual.some((v) => arr.includes(asString(v).toLowerCase()));
      }
      return !arr.includes(asString(actual).toLowerCase());
    }
    case 'dateOn': {
      const a = normalizeDateOnly(asString(actual));
      const b = normalizeDateOnly(asString(rule.value));
      return a !== null && b !== null && a === b;
    }
    case 'dateBefore': {
      const a = normalizeDateOnly(asString(actual));
      const b = normalizeDateOnly(asString(rule.value));
      return a !== null && b !== null && a < b;
    }
    case 'dateAfter': {
      const a = normalizeDateOnly(asString(actual));
      const b = normalizeDateOnly(asString(rule.value));
      return a !== null && b !== null && a > b;
    }
    case 'dateBetween': {
      const arr = valuesArray(rule);
      const a = normalizeDateOnly(asString(actual));
      const lo = normalizeDateOnly(asString(arr[0]));
      const hi = normalizeDateOnly(asString(arr[1]));
      if (!a || !lo || !hi) return false;
      return a >= lo && a <= hi;
    }
    default:
      return true;
  }
}

/* -------------------------------------------------------------------------- */
/*                                 Loaders                                    */
/* -------------------------------------------------------------------------- */

async function loadAllRows(entity: EntityKey): Promise<Array<Record<string, unknown>>> {
  const Model = getModelForEntity(entity);
  if (!Model) return [];
  const rows = await (Model as any).findAll();
  return rows.map(toPlain);
}

/**
 * Hydrate a row with joined related rows. The result is mutated to add
 * `__joins[<aliasOrKey>]` arrays of plain rows (one per join).
 */
function attachJoins(
  primary: Record<string, unknown>,
  joins: Array<{ relationship: string; alias?: string; rows: Array<Record<string, unknown>>; targetField: string; alsoMatchPatientCode: boolean; sourceField: string }>,
  primaryEntity: EntityKey,
): void {
  const groups: Record<string, Array<Record<string, unknown>>> = {};
  for (const j of joins) {
    const fromValue = getByPath(primary, j.sourceField);
    const fromCode = j.alsoMatchPatientCode ? (primary as any).patientCode ?? getByPath(primary, 'data.patientCode') : null;
    const matched = j.rows.filter((r) => {
      const target = getByPath(r, j.targetField);
      if (target != null && fromValue != null && asString(target) === asString(fromValue)) return true;
      if (j.alsoMatchPatientCode && fromCode) {
        const targetCode = (r as any).patientCode ?? getByPath(r, 'data.patientCode');
        if (targetCode != null && asString(targetCode) === asString(fromCode)) return true;
      }
      return false;
    });
    groups[j.alias || j.relationship] = matched;
  }
  (primary as any).__joins = groups;
  (primary as any).__primaryEntity = primaryEntity;
}

/* -------------------------------------------------------------------------- */
/*                                Run engine                                  */
/* -------------------------------------------------------------------------- */

/** Evaluate a single rule against a hydrated primary row, picking the right source. */
function evaluateRule(row: Record<string, unknown>, rule: FilterRule): boolean {
  if (!rule.source || rule.source === 'primary') {
    return matchRule(getByPath(row, rule.path), rule);
  }
  const groups = (row as any).__joins as Record<string, Array<Record<string, unknown>>> | undefined;
  const related = groups?.[rule.source] ?? [];
  if (related.length === 0) return false;
  // EXISTS semantics: pass when at least one related row satisfies the rule.
  return related.some((r) => matchRule(getByPath(r, rule.path), rule));
}

function evaluateFilter(row: Record<string, unknown>, node: FilterRule | FilterGroup | undefined): boolean {
  if (!node) return true;
  if (node.kind === 'rule') return evaluateRule(row, node);
  const children = (node.rules || []).filter(Boolean);
  if (children.length === 0) return true;
  if (node.logic === 'OR') return children.some((c) => evaluateFilter(row, c));
  return children.every((c) => evaluateFilter(row, c));
}

/* ---------------------------- Projection / Sort --------------------------- */

function pickColumnValue(row: Record<string, unknown>, col: ExportColumn): unknown {
  if (!col.source || col.source === 'primary') {
    return getByPath(row, col.path);
  }
  const groups = (row as any).__joins as Record<string, Array<Record<string, unknown>>> | undefined;
  const related = groups?.[col.source] ?? [];
  if (related.length === 0) return null;
  if (related.length === 1) return getByPath(related[0], col.path);
  // Multi-related: join unique scalar values with " | " for CSV friendliness.
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of related) {
    const v = getByPath(r, col.path);
    if (v == null) continue;
    const s = typeof v === 'string' ? v : Array.isArray(v) ? v.map(asString).join(', ') : asString(v);
    if (!s) continue;
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out.join(' | ');
}

function projectRow(row: Record<string, unknown>, columns: ExportColumn[]): Record<string, unknown> {
  if (!columns || columns.length === 0) {
    const { __joins, __primaryEntity, ...rest } = row as any;
    void __joins;
    void __primaryEntity;
    return rest as Record<string, unknown>;
  }
  const out: Record<string, unknown> = {};
  for (const col of columns) {
    const value = pickColumnValue(row, col);
    out[col.label || `${col.source}.${col.path}`] = value;
  }
  return out;
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  const aNum = asNumber(a);
  const bNum = asNumber(b);
  if (aNum !== null && bNum !== null) return aNum - bNum;
  return asString(a).localeCompare(asString(b));
}

/* --------------------------------- Run ------------------------------------ */

export async function runExport(
  definition: ExportDefinition,
): Promise<{ columns: ExportColumn[]; rows: Array<Record<string, unknown>>; total: number; rangeApplied: Array<{ from: string; to: string }> | null; rangeField: string }> {
  const descriptor = ENTITY_DESCRIPTORS[definition.primaryEntity];
  if (!descriptor) throw new Error(`Unknown entity: ${definition.primaryEntity}`);

  const windows = await resolveRangeToWindows(definition.range);
  const rangeField = definition.rangeField || descriptor.defaultDateField;

  const primary = await loadAllRows(definition.primaryEntity);

  const joinDescriptors: Array<{ relationship: string; alias?: string; rows: Array<Record<string, unknown>>; targetField: string; alsoMatchPatientCode: boolean; sourceField: string }> = [];
  for (const join of definition.joins || []) {
    const rel = descriptor.relationships.find((r) => r.key === join.relationship);
    if (!rel) continue;
    const rows = await loadAllRows(rel.to);
    joinDescriptors.push({
      relationship: rel.key,
      alias: join.alias,
      rows,
      targetField: rel.toField,
      alsoMatchPatientCode: !!rel.alsoMatchPatientCode,
      sourceField: rel.from,
    });
  }

  for (const row of primary) {
    if (joinDescriptors.length > 0) {
      attachJoins(row, joinDescriptors, definition.primaryEntity);
    }
  }

  const filtered = primary.filter((row) => {
    const dateValue = normalizeDateOnly(asString(getByPath(row, rangeField)));
    if (!isInWindows(dateValue, windows)) return false;
    if (!evaluateFilter(row, definition.filters)) return false;
    return true;
  });

  if (definition.sort && definition.sort.length > 0) {
    filtered.sort((a, b) => {
      for (const s of definition.sort!) {
        const av = pickColumnValue(a, { source: s.source, path: s.path, label: '' });
        const bv = pickColumnValue(b, { source: s.source, path: s.path, label: '' });
        const cmp = compareValues(av, bv);
        if (cmp !== 0) return s.direction === 'desc' ? -cmp : cmp;
      }
      return 0;
    });
  }

  const limit = typeof definition.limit === 'number' && definition.limit > 0 ? definition.limit : undefined;
  const sliced = limit ? filtered.slice(0, limit) : filtered;

  const columns =
    definition.columns && definition.columns.length > 0
      ? definition.columns
      : descriptor.fields.map((f) => ({ source: 'primary', path: f.path, label: f.label }));

  const rows = sliced.map((row) => projectRow(row, columns));
  return { columns, rows, total: filtered.length, rangeApplied: windows, rangeField };
}

/* -------------------------------------------------------------------------- */
/*                                 CSV writer                                 */
/* -------------------------------------------------------------------------- */

function escapeCsv(value: unknown): string {
  if (value === null || value === undefined) return '';
  let s: string;
  if (Array.isArray(value)) s = value.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' | ');
  else if (typeof value === 'object') s = JSON.stringify(value);
  else s = String(value);
  if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function rowsToCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  const lines = [headers.map(escapeCsv).join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => escapeCsv(r[h])).join(','));
  }
  // Excel-friendly UTF-8 BOM prefix to keep diacritics legible.
  return '\uFEFF' + lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/*                                 Presets                                    */
/* -------------------------------------------------------------------------- */

export type PresetInput = {
  name: string;
  description?: string | null;
  definition: ExportDefinition;
};

export type PresetActor = {
  id: string;
  email: string;
  displayName?: string | null;
};

function nowIso(): string {
  return new Date().toISOString();
}

export async function listPresets(): Promise<Array<Record<string, unknown>>> {
  const rows = await ExportPreset.findAll({ order: [['updatedAt', 'DESC']] });
  return rows.map(toPlain);
}

export async function createPreset(input: PresetInput, actor: PresetActor): Promise<Record<string, unknown>> {
  const ts = nowIso();
  const id = randomUUID();
  await ExportPreset.create({
    id,
    name: String(input.name).trim(),
    description: input.description ? String(input.description) : null,
    definition: input.definition as unknown as Record<string, unknown>,
    createdBy: actor.id,
    createdByName: actor.displayName || actor.email,
    updatedBy: actor.id,
    updatedByName: actor.displayName || actor.email,
    createdAt: ts,
    updatedAt: ts,
  });
  const row = await ExportPreset.findByPk(id);
  return toPlain(row!);
}

export async function updatePreset(id: string, input: PresetInput, actor: PresetActor): Promise<Record<string, unknown> | null> {
  const row = await ExportPreset.findByPk(id);
  if (!row) return null;
  const ts = nowIso();
  row.name = String(input.name).trim();
  row.description = input.description ? String(input.description) : null;
  row.definition = input.definition as unknown as Record<string, unknown>;
  row.updatedBy = actor.id;
  row.updatedByName = actor.displayName || actor.email;
  row.updatedAt = ts;
  await row.save();
  return toPlain(row);
}

export async function deletePreset(id: string): Promise<boolean> {
  const row = await ExportPreset.findByPk(id);
  if (!row) return false;
  await row.destroy();
  return true;
}

export async function getPreset(id: string): Promise<Record<string, unknown> | null> {
  const row = await ExportPreset.findByPk(id);
  return row ? toPlain(row) : null;
}
