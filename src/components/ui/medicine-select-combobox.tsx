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
import { Badge } from "./badge";
import { cn } from "./utils";

export interface MedicineSelectListItem {
  _id: string;
  name: string;
  barcode: string;
  kinds?: unknown[] | null;
}

const DEFAULT_INITIAL_VISIBLE = 25;
const DEFAULT_MAX_SEARCH_RESULTS = 200;

export interface MedicineSelectComboboxProps {
  value: string;
  onValueChange: (medicineId: string) => void;
  medicines: MedicineSelectListItem[];
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  /** When search is empty, only this many rows render (full list still loads; filter is UI-only). */
  initialVisibleLimit?: number;
  /** Cap matches when the user types (avoids huge DOM). */
  maxSearchResults?: number;
  id?: string;
  triggerClassName?: string;
  popoverContentClassName?: string;
  align?: "start" | "center" | "end";
}

function filterMedicines(items: MedicineSelectListItem[], q: string) {
  const trimmed = q.trim().toLowerCase();
  if (!trimmed) return items;
  return items.filter(
    (m) =>
      m.name.toLowerCase().includes(trimmed) || m.barcode.toLowerCase().includes(trimmed),
  );
}

function visibleMedicines(
  medicines: MedicineSelectListItem[],
  value: string,
  query: string,
  initialLimit: number,
  searchCap: number,
): MedicineSelectListItem[] {
  const selected = value ? medicines.find((m) => m._id === value) : undefined;
  const q = query.trim();

  if (!q) {
    const slice = medicines.slice(0, initialLimit);
    if (selected && !slice.some((m) => m._id === selected._id)) {
      return [selected, ...slice.filter((m) => m._id !== selected._id)].slice(0, initialLimit);
    }
    return slice;
  }

  const filtered = filterMedicines(medicines, q).slice(0, searchCap);
  if (selected && !filtered.some((m) => m._id === selected._id)) {
    return [selected, ...filtered.filter((m) => m._id !== selected._id)].slice(0, searchCap);
  }
  return filtered;
}

export function MedicineSelectCombobox({
  value,
  onValueChange,
  medicines,
  disabled = false,
  placeholder = "Select medicine",
  searchPlaceholder = "Search name or barcode…",
  emptyMessage = "No medicine found.",
  initialVisibleLimit = DEFAULT_INITIAL_VISIBLE,
  maxSearchResults = DEFAULT_MAX_SEARCH_RESULTS,
  id,
  triggerClassName,
  popoverContentClassName,
  align = "start",
}: MedicineSelectComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const selectedLabel = useMemo(() => {
    if (!value) return null;
    return medicines.find((m) => m._id === value)?.name ?? null;
  }, [value, medicines]);

  const displayedMedicines = useMemo(
    () => visibleMedicines(medicines, value, query, initialVisibleLimit, maxSearchResults),
    [medicines, value, query, initialVisibleLimit, maxSearchResults],
  );

  const showSearchHint =
    medicines.length > initialVisibleLimit && !query.trim();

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
          disabled={disabled}
          className={cn(
            "border-input data-[placeholder]:text-muted-foreground [&_svg:not([class*='text-'])]:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex w-full min-w-0 items-center justify-between gap-2 rounded-md border bg-input-background px-3 py-2 text-sm font-normal shadow-none transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 h-8 hover:bg-input-background",
            triggerClassName,
          )}
        >
          <span
            data-slot="select-value"
            className={cn("min-w-0 flex-1 truncate text-left", !selectedLabel && "text-muted-foreground")}
          >
            {selectedLabel ?? placeholder}
          </span>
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
              Type to search — showing {Math.min(initialVisibleLimit, medicines.length)} of{" "}
              {medicines.length}
            </p>
          )}
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {displayedMedicines.map((med) => (
                <CommandItem
                  key={med._id}
                  value={med._id}
                  keywords={[med.name, med.barcode]}
                  onSelect={() => {
                    onValueChange(med._id);
                    setOpen(false);
                    setQuery("");
                  }}
                  className="items-start py-2.5"
                >
                  <Check
                    className={cn("mr-2 mt-0.5 size-4 shrink-0", value === med._id ? "opacity-100" : "opacity-0")}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-foreground">{med.name}</span>
                      <p className="text-xs text-muted-foreground">{med.barcode}</p>
                    </div>
                    <Badge variant="secondary" className="w-fit shrink-0">
                      {Array.isArray(med.kinds) ? med.kinds.length : 0} kinds
                    </Badge>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
