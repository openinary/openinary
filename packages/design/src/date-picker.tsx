"use client";

import { useState } from "react";
import { Calendar, type DateFieldProps, DatePopover } from "./calendar";
import { formatDay } from "./dates";

export interface DatePickerProps extends DateFieldProps {
  /** The day, `YYYY-MM-DD`, or `null`. Makes it controlled. */
  value?: string | null;
  /** The day it starts with, when it is not controlled. */
  defaultValue?: string | null;
  /** Called with the day picked, or `null` when it is cleared. */
  onValueChange?: (value: string | null) => void;
}

/** A field that opens a month to pick one day. Put it in a `Field`, which names it. */
export function DatePicker({
  value,
  defaultValue = null,
  onValueChange,
  min,
  max,
  clearable,
  placeholder = "Pick a date",
  locale = "en-US",
  ...props
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(defaultValue);
  const day = (value === undefined ? own : value) || null;

  const pick = (next: string | null) => {
    setOwn(next);
    setOpen(false);
    if (next !== day) onValueChange?.(next);
  };

  return (
    <DatePopover
      {...props}
      open={open}
      onOpenChange={setOpen}
      title="Pick a date"
      text={day && formatDay(day, locale)}
      value={day ?? ""}
      placeholder={placeholder}
      onClear={clearable ? () => pick(null) : undefined}
    >
      <Calendar start={day ?? undefined} end={day ?? undefined} min={min} max={max} locale={locale} onPick={pick} />
    </DatePopover>
  );
}
