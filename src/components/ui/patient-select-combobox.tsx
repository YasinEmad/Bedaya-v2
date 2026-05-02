"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { Button } from "./button";
import { cn } from "./utils";

export type PatientSelectOption = { id: string; label: string; badgeLabel?: string };

const DEFAULT_INITIAL_VISIBLE = 25;
const DEFAULT_MAX_SEARCH_RESULTS = 200;

export interface PatientSelectComboboxProps {
  value: string;
  onValueChange: (patientId: string) => void;
  options: PatientSelectOption[];
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  /** When search is empty, only this many rows render (full list may still be fetched elsewhere). */
  initialVisibleLimit?: number;
  maxSearchResults?: number;
  id?: string;
  /** Marks the control as required for assistive tech (pair with a visible * on the label). */
  required?: boolean;
  triggerClassName?: string;
  popoverContentClassName?: string;
  align?: "start" | "center" | "end";
}

function filterPatientOptions(options: PatientSelectOption[], q: string) {
  const trimmed = q.trim().toLowerCase();
  if (!trimmed) return options;
  return options.filter((o) => o.label.toLowerCase().includes(trimmed));
}

function visiblePatientOptions(
  options: PatientSelectOption[],
  value: string,
  query: string,
  initialLimit: number,
  searchCap: number,
): PatientSelectOption[] {
  const selected = value ? options.find((o) => o.id === value) : undefined;
  const q = query.trim();

  if (!q) {
    const slice = options.slice(0, initialLimit);
    if (selected && !slice.some((o) => o.id === selected.id)) {
      return [selected, ...slice.filter((o) => o.id !== selected.id)].slice(0, initialLimit);
    }
    return slice;
  }

  const filtered = filterPatientOptions(options, q).slice(0, searchCap);
  if (selected && !filtered.some((o) => o.id === selected.id)) {
    return [selected, ...filtered.filter((o) => o.id !== selected.id)].slice(0, searchCap);
  }
  return filtered;
}

export function PatientSelectCombobox({
  value,
  onValueChange,
  options,
  disabled = false,
  placeholder = "Select patient",
  searchPlaceholder = "Search patient…",
  emptyMessage = "No patient found.",
  initialVisibleLimit = DEFAULT_INITIAL_VISIBLE,
  maxSearchResults = DEFAULT_MAX_SEARCH_RESULTS,
  id,
  required = false,
  triggerClassName,
  popoverContentClassName,
  align = "start",
}: PatientSelectComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const selectedOption = useMemo(() => {
    if (!value) return null;
    return options.find((o) => o.id === value) ?? null;
  }, [value, options]);

  const displayedOptions = useMemo(
    () => visiblePatientOptions(options, value, query, initialVisibleLimit, maxSearchResults),
    [options, value, query, initialVisibleLimit, maxSearchResults],
  );

  const showSearchHint = options.length > initialVisibleLimit && !query.trim();

  return (
    <Popover
      modal
      open={open && !disabled}
      onOpenChange={(o) => {
        if (!disabled) {
          setOpen(o);
          if (!o) setQuery("");
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-required={required || undefined}
          disabled={disabled}
          className={cn(
            "border-input data-[placeholder]:text-muted-foreground [&_svg:not([class*='text-'])]:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex w-full min-w-0 items-center justify-between gap-2 rounded-md border bg-input-background px-3 py-2 text-sm font-normal shadow-none transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 h-8 hover:bg-input-background",
            triggerClassName,
          )}
        >
          <span
            data-slot="select-value"
            className={cn("min-w-0 flex-1 truncate text-left", !selectedOption && "text-muted-foreground")}
          >
            {selectedOption?.label ?? placeholder}
          </span>
          {selectedOption?.badgeLabel ? (
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/60 dark:text-amber-100">
              {selectedOption.badgeLabel}
            </span>
          ) : null}
          <ChevronDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className={cn(
          "z-[100] flex max-h-[min(320px,70vh)] min-h-0 w-[var(--radix-popover-trigger-width)] min-w-[var(--radix-popover-trigger-width)] flex-col overflow-hidden p-0",
          popoverContentClassName,
        )}
      >
        <Command shouldFilter={false} className="min-h-0 flex-1">
          <CommandInput
            placeholder={searchPlaceholder}
            value={query}
            onValueChange={setQuery}
          />
          {showSearchHint && (
            <p className="border-b px-3 py-2 text-xs text-muted-foreground">
              Type to search — showing {Math.min(initialVisibleLimit, options.length)} of{" "}
              {options.length}
            </p>
          )}
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {displayedOptions.map((opt, index) => (
                <CommandItem
                  key={opt.id ? `patient-${opt.id}` : `patient-fallback-${index}-${opt.label}`}
                  value={opt.id}
                  keywords={[opt.label]}
                  onSelect={() => {
                    onValueChange(opt.id);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  <Check
                    className={cn("mr-2 size-4 shrink-0", value === opt.id ? "opacity-100" : "opacity-0")}
                  />
                  <span className="truncate">{opt.label}</span>
                  {opt.badgeLabel ? (
                    <span className="ml-auto inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/60 dark:text-amber-100">
                      {opt.badgeLabel}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
