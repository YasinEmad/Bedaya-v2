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

export type PatientSelectOption = { id: string; label: string };

export interface PatientSelectComboboxProps {
  value: string;
  onValueChange: (patientId: string) => void;
  options: PatientSelectOption[];
  disabled?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  id?: string;
  triggerClassName?: string;
  popoverContentClassName?: string;
  align?: "start" | "center" | "end";
}

export function PatientSelectCombobox({
  value,
  onValueChange,
  options,
  disabled = false,
  placeholder = "Select patient",
  searchPlaceholder = "Search patient…",
  emptyMessage = "No patient found.",
  id,
  triggerClassName,
  popoverContentClassName,
  align = "start",
}: PatientSelectComboboxProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const selectedLabel = useMemo(() => {
    if (!value) return null;
    return options.find((o) => o.id === value)?.label ?? null;
  }, [value, options]);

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
              {options.map((opt) => (
                <CommandItem
                  key={opt.id}
                  value={opt.id}
                  keywords={[opt.label]}
                  onSelect={() => {
                    onValueChange(opt.id);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn("mr-2 size-4 shrink-0", value === opt.id ? "opacity-100" : "opacity-0")}
                  />
                  {opt.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
