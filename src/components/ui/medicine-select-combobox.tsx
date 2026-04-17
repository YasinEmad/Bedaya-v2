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

export interface MedicineSelectComboboxProps {
  value: string;
  onValueChange: (medicineId: string) => void;
  medicines: MedicineSelectListItem[];
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  id?: string;
  triggerClassName?: string;
  popoverContentClassName?: string;
  align?: "start" | "center" | "end";
}

export function MedicineSelectCombobox({
  value,
  onValueChange,
  medicines,
  disabled = false,
  placeholder = "Select medicine",
  searchPlaceholder = "Search name or barcode…",
  emptyMessage = "No medicine found.",
  id,
  triggerClassName,
  popoverContentClassName,
  align = "start",
}: MedicineSelectComboboxProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const selectedLabel = useMemo(() => {
    if (!value) return null;
    return medicines.find((m) => m._id === value)?.name ?? null;
  }, [value, medicines]);

  return (
    <Popover modal={false} open={open && !disabled} onOpenChange={(o) => !disabled && setOpen(o)}>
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
            "border-input data-[placeholder]:text-muted-foreground [&_svg:not([class*='text-'])]:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex w-full min-w-0 items-center justify-between gap-2 rounded-md border bg-input-background px-3 py-2 text-sm font-normal shadow-none transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 h-9 hover:bg-input-background",
            triggerClassName,
          )}
        >
          <span
            data-slot="select-value"
            className={cn("truncate text-left", !selectedLabel && "text-muted-foreground")}
          >
            {selectedLabel ?? placeholder}
          </span>
          <ChevronDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className={cn(
          "z-[100] flex max-h-[min(320px,70vh)] w-[var(--radix-popover-trigger-width)] min-w-[var(--radix-popover-trigger-width)] flex-col p-0",
          popoverContentClassName,
        )}
      >
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {medicines.map((med) => (
                <CommandItem
                  key={med._id}
                  value={med._id}
                  keywords={[med.name, med.barcode]}
                  onSelect={() => {
                    onValueChange(med._id);
                    setOpen(false);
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
