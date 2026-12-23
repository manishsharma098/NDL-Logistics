"use client";

import { useEffect, useState } from "react";
import { format, parse, isValid } from "date-fns";
import { DayPicker } from "react-day-picker";
import { Calendar } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import "react-day-picker/style.css";

function readDate(value?: string) {
  if (!value) return undefined;
  const date = parse(value.slice(0, 10), "yyyy-MM-dd", new Date(2000, 0, 1));
  return isValid(date) ? date : undefined;
}

function writeDate(date: Date) {
  return format(date, "yyyy-MM-dd");
}

function DateButton({
  label,
  empty,
  className,
}: {
  label: string;
  empty: boolean;
  className?: string;
}) {
  return (
    <PopoverTrigger
      className={cn(
        "flex h-11 w-full items-center justify-between rounded-lg border border-border bg-card px-3 text-left text-base text-foreground md:text-sm",
        className,
      )}
    >
      <span className={empty ? "text-muted-foreground" : "text-foreground"}>{label}</span>
      <Calendar className="size-4 text-muted-foreground" />
    </PopoverTrigger>
  );
}

export function DatePicker({
  value = "",
  onChange,
  name,
  placeholder = "Pick a date",
}: {
  value?: string;
  onChange?: (value: string) => void;
  name?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [internal, setInternal] = useState(value);
  const current = onChange ? value : internal;
  const selected = readDate(current);

  useEffect(() => {
    setInternal(value);
  }, [value]);

  function choose(date?: Date) {
    if (!date) return;
    const next = writeDate(date);
    setInternal(next);
    onChange?.(next);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {name ? <input type="hidden" name={name} value={current} /> : null}
      <DateButton label={selected ? format(selected, "dd MMM yyyy") : placeholder} empty={!selected} />
      <PopoverContent>
        <DayPicker
          mode="single"
          selected={selected}
          onSelect={choose}
          className="ndl-calendar"
        />
      </PopoverContent>
    </Popover>
  );
}

export function DateTimePicker({
  value = "",
  onChange,
}: {
  value?: string;
  onChange?: (value: string) => void;
}) {
  const date = value.slice(0, 10);
  const time = value.slice(11, 16) || "09:00";

  function update(nextDate: string, nextTime: string) {
    if (!nextDate) {
      onChange?.("");
      return;
    }
    onChange?.(`${nextDate}T${nextTime || "09:00"}`);
  }

  return (
    <div className="grid grid-cols-[1fr_7.5rem] gap-2">
      <DatePicker value={date} onChange={(nextDate) => update(nextDate, time)} placeholder="Pick a date" />
      <input
        type="time"
        value={date ? time : ""}
        onChange={(event) => update(date, event.target.value)}
        className="h-11 rounded-lg border border-border bg-card px-2 text-base text-foreground md:text-sm"
        aria-label="Time"
      />
    </div>
  );
}
