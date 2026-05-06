import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { Textarea } from "@ui/textarea";
import { Label } from "@ui/label";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@ui/alert-dialog";
import { apiFetch, apiFetchJson } from "../lib/api";
import {
  queryKeys,
  useExportPresetsQuery,
  useExportSchemaQuery,
  useReportConfigQuery,
} from "../lib/queries";
import type {
  ExportColumn,
  ExportDefinition,
  ExportEntityDescriptor,
  ExportEntityKey,
  ExportFieldDescriptor,
  ExportFieldType,
  ExportFilterGroup,
  ExportFilterOp,
  ExportFilterRule,
  ExportPreset as ExportPresetType,
  ExportPreviewResult,
  ExportRange,
} from "../lib/types/domain";

/* -------------------------------------------------------------------------- */
/*                                   Types                                    */
/* -------------------------------------------------------------------------- */

type EntityCatalogMap = Record<ExportEntityKey, ExportEntityDescriptor>;

const OP_GROUPS: Record<string, Array<{ op: ExportFilterOp; label: string; needsValue?: "single" | "between" | "list" | "none" }>> = {
  text: [
    { op: "equals", label: "equals", needsValue: "single" },
    { op: "notEquals", label: "not equals", needsValue: "single" },
    { op: "contains", label: "contains", needsValue: "single" },
    { op: "notContains", label: "not contains", needsValue: "single" },
    { op: "startsWith", label: "starts with", needsValue: "single" },
    { op: "endsWith", label: "ends with", needsValue: "single" },
    { op: "in", label: "in (comma-separated)", needsValue: "list" },
    { op: "notIn", label: "not in", needsValue: "list" },
    { op: "isEmpty", label: "is empty", needsValue: "none" },
    { op: "isNotEmpty", label: "is not empty", needsValue: "none" },
  ],
  number: [
    { op: "equals", label: "=", needsValue: "single" },
    { op: "notEquals", label: "≠", needsValue: "single" },
    { op: "gt", label: ">", needsValue: "single" },
    { op: "gte", label: "≥", needsValue: "single" },
    { op: "lt", label: "<", needsValue: "single" },
    { op: "lte", label: "≤", needsValue: "single" },
    { op: "between", label: "between", needsValue: "between" },
    { op: "isEmpty", label: "is empty", needsValue: "none" },
    { op: "isNotEmpty", label: "is not empty", needsValue: "none" },
  ],
  boolean: [
    { op: "isTrue", label: "is true", needsValue: "none" },
    { op: "isFalse", label: "is false", needsValue: "none" },
    { op: "isEmpty", label: "is empty", needsValue: "none" },
    { op: "isNotEmpty", label: "is not empty", needsValue: "none" },
  ],
  date: [
    { op: "dateOn", label: "on", needsValue: "single" },
    { op: "dateBefore", label: "before", needsValue: "single" },
    { op: "dateAfter", label: "after", needsValue: "single" },
    { op: "dateBetween", label: "between", needsValue: "between" },
    { op: "isEmpty", label: "is empty", needsValue: "none" },
    { op: "isNotEmpty", label: "is not empty", needsValue: "none" },
  ],
  array: [
    { op: "contains", label: "contains value", needsValue: "single" },
    { op: "in", label: "any of", needsValue: "list" },
    { op: "isEmpty", label: "is empty", needsValue: "none" },
    { op: "isNotEmpty", label: "is not empty", needsValue: "none" },
  ],
};

function opsForType(type: ExportFieldType) {
  if (type === "number") return OP_GROUPS.number;
  if (type === "boolean") return OP_GROUPS.boolean;
  if (type === "date") return OP_GROUPS.date;
  if (type === "array") return OP_GROUPS.array;
  return OP_GROUPS.text;
}

function emptyDefinition(primary: ExportEntityKey): ExportDefinition {
  return {
    primaryEntity: primary,
    joins: [],
    columns: [],
    filters: { kind: "group", logic: "AND", rules: [] },
    range: { mode: "all" },
    sort: [],
  };
}

/** Combine descriptor fields with discovered JSONB paths, marking discovered ones with type "auto". */
function fieldsForSource(
  source: string,
  primary: ExportEntityDescriptor,
  catalog: EntityCatalogMap,
): ExportFieldDescriptor[] {
  if (!source || source === "primary") {
    return [
      ...primary.fields,
      ...primary.discoveredPaths.map((p) => ({
        path: p,
        label: p,
        type: "auto" as const,
        group: "Discovered",
      })),
    ];
  }
  const rel = primary.relationships.find((r) => r.key === source);
  if (!rel) return [];
  const target = catalog[rel.to];
  if (!target) return [];
  return [
    ...target.fields,
    ...target.discoveredPaths.map((p) => ({
      path: p,
      label: p,
      type: "auto" as const,
      group: "Discovered",
    })),
  ];
}

function fieldByPath(fields: ExportFieldDescriptor[], path: string): ExportFieldDescriptor | undefined {
  return fields.find((f) => f.path === path);
}

function sourceLabel(
  source: string,
  primary: ExportEntityDescriptor,
  catalog: EntityCatalogMap,
): string {
  if (!source || source === "primary") return primary.label;
  const rel = primary.relationships.find((r) => r.key === source);
  if (!rel) return source;
  return `${rel.label} (${catalog[rel.to]?.label ?? rel.to})`;
}

function normalizeDefinition(def: ExportDefinition | undefined, fallbackEntity: ExportEntityKey): ExportDefinition {
  if (!def || typeof def !== "object") return emptyDefinition(fallbackEntity);
  return {
    primaryEntity: def.primaryEntity || fallbackEntity,
    joins: Array.isArray(def.joins) ? def.joins : [],
    columns: Array.isArray(def.columns) ? def.columns : [],
    filters: def.filters && typeof def.filters === "object"
      ? def.filters
      : { kind: "group", logic: "AND", rules: [] },
    range: def.range ?? { mode: "all" },
    rangeField: def.rangeField,
    sort: Array.isArray(def.sort) ? def.sort : [],
    limit: typeof def.limit === "number" ? def.limit : undefined,
  };
}

/* -------------------------------------------------------------------------- */
/*                              Range Selector                                */
/* -------------------------------------------------------------------------- */

function RangeSelector({
  range,
  onChange,
  convoyStartDate,
}: {
  range: ExportRange;
  onChange: (next: ExportRange) => void;
  convoyStartDate: string | null;
}) {
  const isMultiDays = range.mode === "convoyDays";
  const selectedDays = isMultiDays ? new Set((range as { mode: "convoyDays"; days: number[] }).days || []) : new Set<number>();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={range.mode === "all" ? "default" : "outline"}
          size="sm"
          onClick={() => onChange({ mode: "all" })}
        >
          All time
        </Button>
        <Button
          type="button"
          variant={range.mode === "today" ? "default" : "outline"}
          size="sm"
          onClick={() => onChange({ mode: "today" })}
        >
          Today
        </Button>
        {[1, 2, 3, 4, 5, 6, 7].map((day) => {
          const isSingle = range.mode === "convoyDay" && (range as { mode: "convoyDay"; day: number }).day === day;
          const isInMulti = isMultiDays && selectedDays.has(day);
          return (
            <Button
              key={day}
              type="button"
              variant={isSingle || isInMulti ? "default" : "outline"}
              size="sm"
              disabled={!convoyStartDate}
              onClick={() => {
                if (isMultiDays) {
                  const next = new Set(selectedDays);
                  if (next.has(day)) next.delete(day);
                  else next.add(day);
                  onChange({ mode: "convoyDays", days: Array.from(next).sort((a, b) => a - b) });
                  return;
                }
                onChange({ mode: "convoyDay", day });
              }}
              title={!convoyStartDate ? "Set Day 1 in the Report module first" : undefined}
            >
              Day {day}
            </Button>
          );
        })}
        <Button
          type="button"
          variant={isMultiDays ? "default" : "outline"}
          size="sm"
          disabled={!convoyStartDate}
          onClick={() => {
            if (isMultiDays) {
              onChange({ mode: "all" });
              return;
            }
            const seed = range.mode === "convoyDay"
              ? [(range as { mode: "convoyDay"; day: number }).day]
              : [];
            onChange({ mode: "convoyDays", days: seed });
          }}
          title="Pick multiple convoy days"
        >
          Multi-day
        </Button>
        <Button
          type="button"
          variant={range.mode === "custom" ? "default" : "outline"}
          size="sm"
          onClick={() => onChange({ mode: "custom", from: null, to: null })}
        >
          Custom range
        </Button>
      </div>

      {range.mode === "custom" ? (
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label className="text-xs text-muted-foreground">From</Label>
            <Input
              type="date"
              value={range.from ?? ""}
              onChange={(e) => onChange({ mode: "custom", from: e.target.value || null, to: range.to ?? null })}
              className="mt-1"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">To</Label>
            <Input
              type="date"
              value={range.to ?? ""}
              onChange={(e) => onChange({ mode: "custom", from: range.from ?? null, to: e.target.value || null })}
              className="mt-1"
            />
          </div>
        </div>
      ) : null}

      {!convoyStartDate ? (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          Day 1 not set yet. Use the Report module to set the convoy start date — once set, "Day 1..7" map to real dates.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Day 1 = {convoyStartDate}. Single click "Day N" to pick one day, or use "Multi-day" to combine several.
        </p>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Field Picker                                  */
/* -------------------------------------------------------------------------- */

function FieldPicker({
  primary,
  catalog,
  selectedSource,
  selectedPath,
  onChange,
  className,
}: {
  primary: ExportEntityDescriptor;
  catalog: EntityCatalogMap;
  selectedSource: string;
  selectedPath: string;
  onChange: (source: string, path: string) => void;
  className?: string;
}) {
  const sources = useMemo(() => {
    const out: Array<{ value: string; label: string }> = [
      { value: "primary", label: primary.label },
    ];
    for (const join of primary.relationships) {
      out.push({ value: join.key, label: `${join.label} (${catalog[join.to]?.label ?? join.to})` });
    }
    return out;
  }, [primary, catalog]);

  const fields = useMemo(
    () => fieldsForSource(selectedSource || "primary", primary, catalog),
    [primary, catalog, selectedSource],
  );

  const grouped = useMemo(() => {
    const groups = new Map<string, ExportFieldDescriptor[]>();
    for (const f of fields) {
      const g = f.group || "General";
      const arr = groups.get(g) ?? [];
      arr.push(f);
      groups.set(g, arr);
    }
    return Array.from(groups.entries());
  }, [fields]);

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className ?? ""}`}>
      <Select
        value={selectedSource || "primary"}
        onValueChange={(value) => {
          const nextFields = fieldsForSource(value, primary, catalog);
          const fallback = nextFields[0]?.path ?? "";
          onChange(value, fallback);
        }}
      >
        <SelectTrigger className="w-56">
          <SelectValue placeholder="Source..." />
        </SelectTrigger>
        <SelectContent>
          {sources.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={selectedPath || ""}
        onValueChange={(value) => onChange(selectedSource || "primary", value)}
      >
        <SelectTrigger className="min-w-[16rem] flex-1">
          <SelectValue placeholder="Field..." />
        </SelectTrigger>
        <SelectContent className="max-h-[60vh]">
          {grouped.map(([group, items]) => (
            <SelectGroup key={group}>
              <SelectLabel>{group}</SelectLabel>
              {items.map((f) => (
                <SelectItem key={`${group}::${f.path}`} value={f.path}>
                  <span className="truncate">
                    {f.label}
                    <span className="ml-2 text-xs text-muted-foreground">{f.path}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Filter Builder                                */
/* -------------------------------------------------------------------------- */

function RuleEditor({
  rule,
  primary,
  catalog,
  onChange,
  onRemove,
}: {
  rule: ExportFilterRule;
  primary: ExportEntityDescriptor;
  catalog: EntityCatalogMap;
  onChange: (next: ExportFilterRule) => void;
  onRemove: () => void;
}) {
  const fields = useMemo(
    () => fieldsForSource(rule.source || "primary", primary, catalog),
    [primary, catalog, rule.source],
  );
  const field = fieldByPath(fields, rule.path);
  const ops = opsForType(field?.type ?? "string");
  const opMeta = ops.find((o) => o.op === rule.op) ?? ops[0];
  const needs = opMeta?.needsValue ?? "single";

  return (
    <div className="rounded-md border border-border bg-background/50 p-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <FieldPicker
          primary={primary}
          catalog={catalog}
          selectedSource={rule.source || "primary"}
          selectedPath={rule.path}
          onChange={(source, path) => {
            const nextFields = fieldsForSource(source, primary, catalog);
            const nextField = fieldByPath(nextFields, path);
            const nextOps = opsForType(nextField?.type ?? "string");
            const nextOp = nextOps.find((o) => o.op === rule.op)?.op ?? nextOps[0]?.op ?? "equals";
            onChange({ ...rule, source, path, op: nextOp });
          }}
          className="flex-1 min-w-[20rem]"
        />
        <Select
          value={rule.op}
          onValueChange={(value) => onChange({ ...rule, op: value as ExportFilterOp })}
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Operator" />
          </SelectTrigger>
          <SelectContent>
            {ops.map((o) => (
              <SelectItem key={o.op} value={o.op}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove} className="text-rose-600">
          <X className="size-4" />
        </Button>
      </div>

      {needs === "single" ? (
        field?.enum ? (
          <Select
            value={(rule.value as string) ?? ""}
            onValueChange={(value) => onChange({ ...rule, value })}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Value..." />
            </SelectTrigger>
            <SelectContent>
              {field.enum.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : field?.type === "date" ? (
          <Input
            type="date"
            value={(rule.value as string) ?? ""}
            onChange={(e) => onChange({ ...rule, value: e.target.value })}
          />
        ) : field?.type === "number" ? (
          <Input
            type="number"
            value={(rule.value as number | string | undefined) ?? ""}
            onChange={(e) => onChange({ ...rule, value: e.target.value })}
            placeholder="Value"
          />
        ) : (
          <Input
            type="text"
            value={(rule.value as string) ?? ""}
            onChange={(e) => onChange({ ...rule, value: e.target.value })}
            placeholder="Value"
          />
        )
      ) : null}

      {needs === "between" ? (
        <div className="grid grid-cols-2 gap-2">
          <Input
            type={field?.type === "date" ? "date" : "number"}
            value={((rule.values?.[0] ?? "") as string)}
            onChange={(e) => {
              const next = [...(rule.values || ["", ""])];
              next[0] = e.target.value;
              onChange({ ...rule, values: next });
            }}
            placeholder="From"
          />
          <Input
            type={field?.type === "date" ? "date" : "number"}
            value={((rule.values?.[1] ?? "") as string)}
            onChange={(e) => {
              const next = [...(rule.values || ["", ""])];
              next[1] = e.target.value;
              onChange({ ...rule, values: next });
            }}
            placeholder="To"
          />
        </div>
      ) : null}

      {needs === "list" ? (
        <Input
          type="text"
          value={
            Array.isArray(rule.values)
              ? rule.values.join(", ")
              : typeof rule.value === "string"
                ? rule.value
                : ""
          }
          onChange={(e) => onChange({ ...rule, values: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
          placeholder="comma, separated, values"
        />
      ) : null}
    </div>
  );
}

function GroupEditor({
  group,
  primary,
  catalog,
  onChange,
  onRemove,
  level,
}: {
  group: ExportFilterGroup;
  primary: ExportEntityDescriptor;
  catalog: EntityCatalogMap;
  onChange: (next: ExportFilterGroup) => void;
  onRemove?: () => void;
  level: number;
}) {
  const updateChild = (idx: number, next: ExportFilterRule | ExportFilterGroup | null) => {
    const rules = [...group.rules];
    if (next === null) rules.splice(idx, 1);
    else rules[idx] = next;
    onChange({ ...group, rules });
  };

  const addRule = () => {
    const fields = primary.fields;
    const first = fields[0];
    onChange({
      ...group,
      rules: [
        ...group.rules,
        {
          kind: "rule",
          source: "primary",
          path: first?.path ?? "",
          op: "equals",
          value: "",
        },
      ],
    });
  };

  const addGroup = () => {
    onChange({
      ...group,
      rules: [
        ...group.rules,
        { kind: "group", logic: "AND", rules: [] },
      ],
    });
  };

  return (
    <div
      className={`rounded-md border ${level === 0 ? "border-dashed" : "border-solid"} border-border p-2 space-y-2 bg-muted/30`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Select
            value={group.logic}
            onValueChange={(value) => onChange({ ...group, logic: value as "AND" | "OR" })}
          >
            <SelectTrigger className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="AND">AND</SelectItem>
              <SelectItem value="OR">OR</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">All children evaluated as {group.logic}</span>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={addRule}>
            <Plus className="size-4 mr-1" /> Rule
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={addGroup}>
            <Plus className="size-4 mr-1" /> Group
          </Button>
          {onRemove ? (
            <Button type="button" variant="ghost" size="sm" onClick={onRemove} className="text-rose-600">
              <Trash2 className="size-4" />
            </Button>
          ) : null}
        </div>
      </div>
      <div className="space-y-2">
        {group.rules.length === 0 ? (
          <div className="rounded border border-dashed border-border bg-background/50 p-3 text-sm text-muted-foreground">
            No conditions. Add a rule or sub-group.
          </div>
        ) : (
          group.rules.map((node, idx) =>
            node.kind === "rule" ? (
              <RuleEditor
                key={idx}
                rule={node}
                primary={primary}
                catalog={catalog}
                onChange={(next) => updateChild(idx, next)}
                onRemove={() => updateChild(idx, null)}
              />
            ) : (
              <GroupEditor
                key={idx}
                group={node}
                primary={primary}
                catalog={catalog}
                onChange={(next) => updateChild(idx, next)}
                onRemove={() => updateChild(idx, null)}
                level={level + 1}
              />
            ),
          )
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  Columns                                   */
/* -------------------------------------------------------------------------- */

function ColumnsEditor({
  columns,
  primary,
  catalog,
  joinedKeys,
  onChange,
}: {
  columns: ExportColumn[];
  primary: ExportEntityDescriptor;
  catalog: EntityCatalogMap;
  joinedKeys: string[];
  onChange: (next: ExportColumn[]) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState<string | null>(null);

  const sources = useMemo(() => {
    const out = [{ key: "primary", label: primary.label }];
    for (const k of joinedKeys) {
      const rel = primary.relationships.find((r) => r.key === k);
      if (rel) out.push({ key: rel.key, label: `${rel.label} (${catalog[rel.to]?.label ?? rel.to})` });
    }
    return out;
  }, [primary, catalog, joinedKeys]);

  const removeColumn = (idx: number) => {
    const next = [...columns];
    next.splice(idx, 1);
    onChange(next);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= columns.length) return;
    const next = [...columns];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChange(next);
  };

  const updateLabel = (idx: number, label: string) => {
    const next = [...columns];
    next[idx] = { ...next[idx], label };
    onChange(next);
  };

  const addAllForSource = (source: string) => {
    const fields = source === "primary" ? primary.fields : (() => {
      const rel = primary.relationships.find((r) => r.key === source);
      if (!rel) return [];
      return catalog[rel.to]?.fields ?? [];
    })();
    const existing = new Set(columns.map((c) => `${c.source}::${c.path}`));
    const next = [...columns];
    for (const f of fields) {
      const key = `${source}::${f.path}`;
      if (existing.has(key)) continue;
      next.push({ source, path: f.path, label: f.label });
    }
    onChange(next);
  };

  const clear = () => onChange([]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {sources.map((s) => (
          <div key={s.key} className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPickerOpen(pickerOpen === s.key ? null : s.key)}
            >
              <Plus className="size-4 mr-1" />
              {s.label}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => addAllForSource(s.key)}
              title="Add all curated fields for this source"
            >
              All
            </Button>
          </div>
        ))}
        {columns.length > 0 ? (
          <Button type="button" variant="ghost" size="sm" onClick={clear} className="text-rose-600 ml-auto">
            <Trash2 className="size-4 mr-1" />
            Clear all
          </Button>
        ) : null}
      </div>

      {pickerOpen ? (
        <div className="rounded-md border border-border bg-background/70 p-2">
          <ColumnPicker
            source={pickerOpen}
            primary={primary}
            catalog={catalog}
            selected={columns}
            onAdd={(col) => onChange([...columns, col])}
            onRemove={(col) =>
              onChange(columns.filter((c) => !(c.source === col.source && c.path === col.path)))
            }
            onClose={() => setPickerOpen(null)}
          />
        </div>
      ) : null}

      <div className="rounded-md border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/60">
            <tr>
              <th className="text-left px-3 py-2 font-semibold w-1/3">Source · Field</th>
              <th className="text-left px-3 py-2 font-semibold">Header in CSV</th>
              <th className="text-right px-3 py-2 font-semibold w-32">Order</th>
            </tr>
          </thead>
          <tbody>
            {columns.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-3 py-4 text-center text-muted-foreground">
                  No columns chosen — the export will include all primary fields by default.
                </td>
              </tr>
            ) : (
              columns.map((col, idx) => (
                <tr key={`${col.source}::${col.path}::${idx}`} className="border-t border-border">
                  <td className="px-3 py-2 align-top">
                    <div className="font-medium">{sourceLabel(col.source, primary, catalog)}</div>
                    <div className="text-xs text-muted-foreground truncate">{col.path}</div>
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      value={col.label}
                      onChange={(e) => updateLabel(idx, e.target.value)}
                      placeholder="Column label"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex gap-1">
                      <Button type="button" variant="ghost" size="sm" onClick={() => move(idx, -1)}>↑</Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => move(idx, 1)}>↓</Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeColumn(idx)}
                        className="text-rose-600"
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ColumnPicker({
  source,
  primary,
  catalog,
  selected,
  onAdd,
  onRemove,
  onClose,
}: {
  source: string;
  primary: ExportEntityDescriptor;
  catalog: EntityCatalogMap;
  selected: ExportColumn[];
  onAdd: (col: ExportColumn) => void;
  onRemove: (col: ExportColumn) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const fields = useMemo(() => fieldsForSource(source, primary, catalog), [source, primary, catalog]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return fields;
    return fields.filter(
      (f) =>
        f.label.toLowerCase().includes(term) ||
        f.path.toLowerCase().includes(term) ||
        (f.group ?? "").toLowerCase().includes(term),
    );
  }, [fields, search]);
  const isSelected = (f: ExportFieldDescriptor) =>
    selected.some((c) => c.source === source && c.path === f.path);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search fields..."
          className="flex-1"
          autoFocus
        />
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Done
        </Button>
      </div>
      <div className="max-h-72 overflow-y-auto rounded border border-border">
        <table className="w-full text-sm">
          <tbody>
            {filtered.map((f) => {
              const selectedNow = isSelected(f);
              return (
                <tr
                  key={`${source}::${f.path}`}
                  className={`border-b border-border last:border-0 ${selectedNow ? "bg-emerald-50/50 dark:bg-emerald-900/10" : ""}`}
                >
                  <td className="px-3 py-1.5 align-top">
                    <div className="font-medium">{f.label}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {(f.group ? `${f.group} · ` : "") + f.path}
                    </div>
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {selectedNow ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onRemove({ source, path: f.path, label: f.label })}
                      >
                        Remove
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => onAdd({ source, path: f.path, label: f.label })}
                      >
                        Add
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Preview Table                               */
/* -------------------------------------------------------------------------- */

function PreviewTable({ result }: { result: ExportPreviewResult }) {
  const headers = result.columns.map((c) => c.label || `${c.source}.${c.path}`);
  return (
    <div className="rounded-md border border-border overflow-hidden">
      <div className="max-h-[40vh] overflow-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/60">
            <tr>
              {headers.map((h) => (
                <th key={h} className="sticky top-0 z-10 bg-muted/90 backdrop-blur text-left px-3 py-2 font-semibold whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.rows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, headers.length)} className="px-3 py-6 text-center text-muted-foreground">
                  No rows match this query.
                </td>
              </tr>
            ) : (
              result.rows.map((row, idx) => (
                <tr key={idx} className="border-t border-border">
                  {headers.map((h) => {
                    const v = row[h];
                    let display: string;
                    if (v === null || v === undefined) display = "";
                    else if (Array.isArray(v))
                      display = v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(", ");
                    else if (typeof v === "object") display = JSON.stringify(v);
                    else display = String(v);
                    return (
                      <td key={h} className="px-3 py-2 align-top max-w-[20rem] truncate" title={display}>
                        {display}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  Builder                                   */
/* -------------------------------------------------------------------------- */

type BuilderProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ExportBuilder({ open, onOpenChange }: BuilderProps) {
  const queryClient = useQueryClient();
  const schemaQuery = useExportSchemaQuery({ enabled: open });
  const presetsQuery = useExportPresetsQuery({ enabled: open });
  const reportConfigQuery = useReportConfigQuery();

  const catalog: EntityCatalogMap = useMemo(() => {
    const out: Partial<EntityCatalogMap> = {};
    for (const e of schemaQuery.data?.data.entities ?? []) {
      out[e.key] = e;
    }
    return out as EntityCatalogMap;
  }, [schemaQuery.data]);

  const [definition, setDefinition] = useState<ExportDefinition>(emptyDefinition("adult_patients"));
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [presetName, setPresetName] = useState("");
  const [presetDescription, setPresetDescription] = useState("");
  const [preview, setPreview] = useState<ExportPreviewResult | null>(null);
  const [showCondtions, setShowConditions] = useState(true);
  const [showColumns, setShowColumns] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const presets = presetsQuery.data?.data ?? [];
  const primary = catalog[definition.primaryEntity];

  /** When the schema arrives and our default entity exists, ensure we land on the first valid one. */
  useEffect(() => {
    if (!open) return;
    if (!schemaQuery.data) return;
    if (!catalog[definition.primaryEntity]) {
      const first = schemaQuery.data.data.entities[0]?.key;
      if (first) setDefinition(emptyDefinition(first));
    }
  }, [open, schemaQuery.data, catalog, definition.primaryEntity]);

  const loadPreset = (preset: ExportPresetType) => {
    const next = normalizeDefinition(preset.definition, "adult_patients");
    setDefinition(next);
    setActivePresetId(preset.id);
    setPresetName(preset.name);
    setPresetDescription(preset.description ?? "");
    setPreview(null);
  };

  const startNew = () => {
    setDefinition(emptyDefinition("adult_patients"));
    setActivePresetId(null);
    setPresetName("");
    setPresetDescription("");
    setPreview(null);
  };

  const previewMutation = useMutation({
    mutationFn: async () => {
      return apiFetchJson<{ data: ExportPreviewResult }>(`/api/v1/exports/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ definition, limit: 100 }),
      });
    },
    onSuccess: (res) => setPreview(res.data),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Preview failed"),
  });

  const downloadCsv = async () => {
    try {
      const res = await apiFetch(`/api/v1/exports/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ definition, name: presetName || primary?.label }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Request failed: ${res.status}`);
      }
      const blob = await res.blob();
      const dispo = res.headers.get("Content-Disposition") || "";
      const match = dispo.match(/filename="([^"]+)"/);
      const name = match?.[1] || `export_${Date.now()}.csv`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Export downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: presetName.trim(),
        description: presetDescription.trim() || null,
        definition,
      };
      if (activePresetId) {
        return apiFetchJson<{ data: ExportPresetType }>(
          `/api/v1/exports/presets/${activePresetId}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );
      }
      return apiFetchJson<{ data: ExportPresetType }>(`/api/v1/exports/presets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.exports.presets });
      setActivePresetId(res.data.id);
      toast.success(activePresetId ? "Preset updated" : "Preset saved");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Save failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) =>
      apiFetchJson<{ data: { deleted: true } }>(`/api/v1/exports/presets/${id}`, {
        method: "DELETE",
      }),
    onSuccess: async (_res, id) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.exports.presets });
      if (activePresetId === id) startNew();
      toast.success("Preset removed");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Delete failed"),
  });

  if (!open) return null;

  const loading = schemaQuery.isLoading || !schemaQuery.data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="fullscreen" className="overflow-hidden p-0">
        <div className="flex h-full w-full flex-col">
          <div className="flex items-center justify-between border-b border-border px-6 py-3">
            <div className="flex items-center gap-2">
              <FileText className="size-5 text-primary" />
              <DialogTitle className="text-xl">Custom Export Builder</DialogTitle>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => schemaQuery.refetch()} title="Refresh schema">
                <RefreshCw className="size-4" />
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-1 items-center justify-center text-muted-foreground gap-2">
              <Loader2 className="size-4 animate-spin" /> Loading schema...
            </div>
          ) : (
            <div className="flex flex-1 min-h-0">
              {/* Sidebar — saved presets */}
              <aside className="w-72 shrink-0 border-r border-border bg-muted/30 flex flex-col">
                <div className="p-3 border-b border-border flex items-center justify-between">
                  <div className="font-semibold">Saved exports</div>
                  <Button size="sm" onClick={startNew}>
                    <Plus className="size-4 mr-1" /> New
                  </Button>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {presetsQuery.isLoading ? (
                    <div className="text-sm text-muted-foreground p-2">Loading...</div>
                  ) : presets.length === 0 ? (
                    <div className="text-sm text-muted-foreground p-2">
                      No saved exports yet. Configure one and click Save.
                    </div>
                  ) : (
                    presets.map((preset) => (
                      <div
                        key={preset.id}
                        className={`rounded-md border p-2 text-sm cursor-pointer transition ${
                          activePresetId === preset.id
                            ? "border-primary bg-primary/5"
                            : "border-border bg-background/70 hover:border-primary/40"
                        }`}
                        onClick={() => loadPreset(preset)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium truncate">{preset.name}</div>
                            {preset.description ? (
                              <div className="text-xs text-muted-foreground line-clamp-2">{preset.description}</div>
                            ) : null}
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {preset.updatedByName || "—"} · {new Date(preset.updatedAt).toLocaleDateString()}
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-rose-600"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(preset.id);
                            }}
                            title="Delete preset"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </aside>

              {/* Main — builder */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {!primary ? (
                  <div className="text-muted-foreground">No entities available.</div>
                ) : (
                  <>
                    {/* Source + joins */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">1. Source</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="flex flex-wrap items-end gap-3">
                          <div className="min-w-[16rem]">
                            <Label className="text-xs text-muted-foreground">Primary table</Label>
                            <Select
                              value={definition.primaryEntity}
                              onValueChange={(value) => {
                                setDefinition((prev) => ({
                                  ...emptyDefinition(value as ExportEntityKey),
                                  range: prev.range,
                                }));
                                setPreview(null);
                              }}
                            >
                              <SelectTrigger className="w-full mt-1">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {schemaQuery.data?.data.entities.map((e) => (
                                  <SelectItem key={e.key} value={e.key}>
                                    {e.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        {primary.relationships.length > 0 ? (
                          <div>
                            <Label className="text-xs text-muted-foreground">Connect related tables</Label>
                            <div className="mt-1 flex flex-wrap gap-2">
                              {primary.relationships.map((rel) => {
                                const isOn = (definition.joins || []).some((j) => j.relationship === rel.key);
                                return (
                                  <Button
                                    key={rel.key}
                                    type="button"
                                    variant={isOn ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => {
                                      setDefinition((prev) => {
                                        const list = prev.joins || [];
                                        const next = isOn
                                          ? list.filter((j) => j.relationship !== rel.key)
                                          : [...list, { relationship: rel.key }];
                                        return { ...prev, joins: next };
                                      });
                                    }}
                                  >
                                    {rel.label}
                                  </Button>
                                );
                              })}
                            </div>
                            <p className="mt-2 text-xs text-muted-foreground">
                              Adding a connection joins matching rows from the related table. Use them to filter
                              (e.g. patients who had a Cardiology visit) or to add their fields as columns.
                            </p>
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>

                    {/* Date filter */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                          <Calendar className="size-4" /> 2. Days
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <RangeSelector
                          range={definition.range ?? { mode: "all" }}
                          onChange={(range) => setDefinition((prev) => ({ ...prev, range }))}
                          convoyStartDate={reportConfigQuery.data?.data.convoyStartDate ?? null}
                        />
                        <div className="mt-3 flex flex-wrap items-end gap-3">
                          <div className="min-w-[16rem]">
                            <Label className="text-xs text-muted-foreground">
                              Date field (defaults to {primary.defaultDateField})
                            </Label>
                            <Input
                              value={definition.rangeField ?? ""}
                              onChange={(e) =>
                                setDefinition((prev) => ({
                                  ...prev,
                                  rangeField: e.target.value || undefined,
                                }))
                              }
                              placeholder={primary.defaultDateField}
                              className="mt-1"
                            />
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Conditions */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 hover:text-foreground"
                            onClick={() => setShowConditions((s) => !s)}
                          >
                            {showCondtions ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                            3. Conditions
                          </button>
                        </CardTitle>
                      </CardHeader>
                      {showCondtions ? (
                        <CardContent>
                          <GroupEditor
                            group={
                              definition.filters ?? { kind: "group", logic: "AND", rules: [] }
                            }
                            primary={primary}
                            catalog={catalog}
                            onChange={(next) => setDefinition((prev) => ({ ...prev, filters: next }))}
                            level={0}
                          />
                          <p className="mt-2 text-xs text-muted-foreground">
                            Tip: Filters on a connected table use "exists at least one match" semantics
                            (e.g. patient who had ≥1 visit with status = referred).
                          </p>
                        </CardContent>
                      ) : null}
                    </Card>

                    {/* Columns */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 hover:text-foreground"
                            onClick={() => setShowColumns((s) => !s)}
                          >
                            {showColumns ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                            4. Columns
                          </button>
                        </CardTitle>
                      </CardHeader>
                      {showColumns ? (
                        <CardContent>
                          <ColumnsEditor
                            columns={definition.columns ?? []}
                            primary={primary}
                            catalog={catalog}
                            joinedKeys={(definition.joins ?? []).map((j) => j.relationship)}
                            onChange={(next) => setDefinition((prev) => ({ ...prev, columns: next }))}
                          />
                        </CardContent>
                      ) : null}
                    </Card>

                    {/* Save preset */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">5. Save as preset</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <Label className="text-xs text-muted-foreground">Preset name</Label>
                            <Input
                              value={presetName}
                              onChange={(e) => setPresetName(e.target.value)}
                              placeholder="e.g. Day 3 patient data"
                              className="mt-1"
                            />
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Description (optional)</Label>
                            <Input
                              value={presetDescription}
                              onChange={(e) => setPresetDescription(e.target.value)}
                              placeholder="Short description"
                              className="mt-1"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            onClick={() => saveMutation.mutate()}
                            disabled={saveMutation.isPending || !presetName.trim()}
                          >
                            {saveMutation.isPending ? (
                              <Loader2 className="size-4 animate-spin mr-1" />
                            ) : activePresetId ? (
                              <Pencil className="size-4 mr-1" />
                            ) : (
                              <Save className="size-4 mr-1" />
                            )}
                            {activePresetId ? "Update preset" : "Save new preset"}
                          </Button>
                          {activePresetId ? (
                            <Button type="button" variant="outline" onClick={startNew}>
                              Save as new
                            </Button>
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Preview / download */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">6. Preview & download</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            onClick={() => previewMutation.mutate()}
                            disabled={previewMutation.isPending}
                          >
                            {previewMutation.isPending ? (
                              <Loader2 className="size-4 animate-spin mr-1" />
                            ) : (
                              <Play className="size-4 mr-1" />
                            )}
                            Run preview (first 100)
                          </Button>
                          <Button type="button" variant="outline" onClick={downloadCsv}>
                            <Download className="size-4 mr-1" /> Download CSV
                          </Button>
                          {preview ? (
                            <span className="text-sm text-muted-foreground">
                              {preview.total} matching row{preview.total === 1 ? "" : "s"} ·
                              {preview.rangeApplied
                                ? ` ${preview.rangeApplied.map((w) => (w.from === w.to ? w.from : `${w.from}→${w.to}`)).join(", ")}`
                                : " all dates"} ·
                              date field <code>{preview.rangeField}</code>
                            </span>
                          ) : null}
                        </div>
                        {preview ? <PreviewTable result={preview} /> : null}
                      </CardContent>
                    </Card>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>

      <AlertDialog
        open={!!confirmDeleteId}
        onOpenChange={(o) => {
          if (!o) setConfirmDeleteId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete preset?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the saved preset for everyone. Existing exports already downloaded are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmDeleteId) deleteMutation.mutate(confirmDeleteId);
                setConfirmDeleteId(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
