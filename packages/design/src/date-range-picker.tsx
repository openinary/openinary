"use client";

import { Check } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Calendar, type DateFieldProps, DatePopover } from "./calendar";
import { addDays, addMonths, clampRange, type DateRange, endOfMonth, formatRange, startOfMonth, today } from "./dates";

export type { DateRange };

const never = () => () => {};

export interface DateRangePreset {
  /** What the row says: "Last 7 days". */
  label: string;
  /** The range, from today's day. */
  range: (today: string) => DateRange;
}

/** The presets shown when none are passed. "Last 7 days" is today and the six days before. */
export const dateRangePresets: DateRangePreset[] = [
  { label: "Today", range: (day) => ({ start: day, end: day }) },
  { label: "Last 7 days", range: (day) => ({ start: addDays(day, -6), end: day }) },
  { label: "Last 30 days", range: (day) => ({ start: addDays(day, -29), end: day }) },
  { label: "Last 90 days", range: (day) => ({ start: addDays(day, -89), end: day }) },
  { label: "This month", range: (day) => ({ start: startOfMonth(day), end: day }) },
  { label: "Last month", range: (day) => ({ start: addMonths(startOfMonth(day), -1), end: endOfMonth(addMonths(startOfMonth(day), -1)) }) },
];

export interface DateRangePickerProps extends DateFieldProps {
  /** `{ start, end }`, both `YYYY-MM-DD` and both included, or `null`. Makes it controlled. */
  value?: DateRange | null;
  /** The range it starts with, when it is not controlled. */
  defaultValue?: DateRange | null;
  /** Called once the range is whole, with the preset when one was clicked. */
  onValueChange?: (value: DateRange | null, preset?: DateRangePreset) => void;
  /** The rows beside the month. `[]` for none. They are cut to `min` and `max`. */
  presets?: DateRangePreset[];
}

/** A field that opens a month to pick a period, with presets for the usual ones. */
export function DateRangePicker({
  value,
  defaultValue = null,
  onValueChange,
  presets = dateRangePresets,
  min,
  max,
  clearable,
  placeholder = "Pick dates",
  locale = "en-US",
  ...props
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(defaultValue);
  // The first day, while the second one is awaited.
  const [first, setFirst] = useState<string>();
  const range = value === undefined ? own : value;

  const commit = (next: DateRange | null, preset?: DateRangePreset) => {
    setOwn(next);
    setFirst(undefined);
    setOpen(false);
    onValueChange?.(next, preset);
  };

  // The server does not know the reader's day: it writes dates, then the browser names the preset.
  const day = useSyncExternalStore<string | null>(never, () => today(), () => null);
  const rows = day
    ? presets.flatMap((preset) => {
        const cut = clampRange(preset.range(day), min, max);
        return cut ? [{ preset, range: cut }] : [];
      })
    : [];
  const active = range && rows.find((row) => row.range.start === range.start && row.range.end === range.end)?.preset;

  return (
    <DatePopover
      {...props}
      open={open}
      onOpenChange={(next, details) => {
        // Escape first drops a half-picked range, then closes.
        if (!next && first && details.reason === "escape-key") return details.cancel(), setFirst(undefined);
        setFirst(undefined);
        setOpen(next);
      }}
      title="Pick dates"
      text={active ? active.label : range && formatRange(range, locale)}
      value={range ? `${range.start}/${range.end}` : ""}
      placeholder={placeholder}
      onClear={clearable ? () => commit(null) : undefined}
    >
      <div className="oi-date-range">
        {rows.length > 0 && (
          <div className="oi-date-presets" role="group" aria-label="Presets">
            {rows.map(({ preset, range: cut }) => (
              <button
                key={preset.label}
                type="button"
                className="oi-row oi-focus"
                aria-pressed={preset === active && !first}
                onClick={() => commit(cut, preset)}
              >
                <span className="oi-row-label">{preset.label}</span>
                <span className="oi-row-check">{preset === active && !first && <Check />}</span>
              </button>
            ))}
          </div>
        )}
        <Calendar
          start={first ?? range?.start}
          end={first ? undefined : range?.end}
          min={min}
          max={max}
          locale={locale}
          onPick={(picked) => (first ? commit(first <= picked ? { start: first, end: picked } : { start: picked, end: first }) : setFirst(picked))}
        />
      </div>
    </DatePopover>
  );
}
