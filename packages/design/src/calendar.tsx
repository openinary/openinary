"use client";

// What Date picker and Date range picker share: the field that opens, and the
// month in it. Its CSS is in date-picker.css.
import { Field } from "@base-ui/react/field";
import { Popover as Base } from "@base-ui/react/popover";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "./button";
import { cx } from "./cx";
import { addDays, addMonths, clampDay, direction, formatDay, monthGrid, startOfMonth, startOfWeek, today, weekStart } from "./dates";

/** What both pickers take, on top of their value. */
export interface DateFieldProps {
  /** The first day that can be picked, `YYYY-MM-DD`. */
  min?: string;
  /** The last day that can be picked, `YYYY-MM-DD`. */
  max?: string;
  /** Shown while there is no value. */
  placeholder?: string;
  /** Adds a Clear button that sets the value to `null`. */
  clearable?: boolean;
  /** The language of the dates and the day a week starts on. Pass it: the server cannot read the browser's. */
  locale?: string;
  /** 28px or 24px tall. Both grow under a finger. */
  size?: "base" | "small";
  /** Cannot be opened. A disabled `Field` sets it too. */
  disabled?: boolean;
  /** The name it has in a form. */
  name?: string;
  /** The edge of the field the calendar lines up with. */
  align?: "start" | "center" | "end";
  /** Names it when there is no `Field` around it. */
  "aria-label"?: string;
  /** Width, margin and position only. */
  className?: string;
}

/** @internal The field, and the popup it opens: a bottom sheet at 640px and under. */
export function DatePopover({
  open,
  onOpenChange,
  title,
  text,
  value,
  placeholder,
  size = "base",
  disabled,
  name,
  align = "start",
  onClear,
  className,
  children,
  ...props
}: Omit<DateFieldProps, "min" | "max" | "locale" | "clearable"> & {
  open: boolean;
  onOpenChange: Base.Root.Props["onOpenChange"];
  title: string;
  /** The value in words, or null. */
  text: string | null;
  /** The value as the form sends it. */
  value: string;
  onClear?: () => void;
  children: React.ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Base.Root open={open} onOpenChange={onOpenChange}>
      <Field.Control
        {...props}
        value={value}
        disabled={disabled}
        name={name}
        // The Field names the button, says if it is wrong, and reads its value.
        render={(control: React.ComponentProps<"input">) => (
          <>
            <Base.Trigger
              {...(control as unknown as Base.Trigger.Props)}
              name={undefined}
              // As a select: a screen reader says the label, then the date.
              role="combobox"
              className={cx("oi-box oi-date-field oi-root", className)}
              data-size={size}
              data-placeholder={text == null ? "" : undefined}
            >
              <CalendarIcon />
              <span className="oi-truncate">{text ?? placeholder}</span>
            </Base.Trigger>
            {control.name && <input type="hidden" name={control.name} value={value} disabled={control.disabled} />}
          </>
        )}
      />
      <Base.Portal>
        <Base.Backdrop className="oi-backdrop oi-sheet-backdrop" />
        <Base.Positioner className="oi-positioner" data-sheet="" align={align} sideOffset={4} collisionPadding={8}>
          <Base.Popup
            ref={popup}
            aria-label={title}
            initialFocus={() => popup.current?.querySelector<HTMLElement>(".oi-calendar-day[tabindex='0']") ?? true}
            className="oi-popup oi-root oi-date-popup"
          >
            {children}
            {onClear && (
              <div className="oi-date-foot">
                <Button variant="ghost" size="small" onClick={onClear} disabled={!value}>
                  Clear
                </Button>
              </div>
            )}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}

/** @internal One month of days. Rendered in an open popup only: it reads the clock. */
export function Calendar({
  start,
  end,
  min,
  max,
  locale,
  onPick,
}: {
  start?: string;
  /** Undefined while the second day of a range is being chosen. */
  end?: string;
  min?: string;
  max?: string;
  locale: string;
  onPick: (day: string) => void;
}) {
  const now = today();
  // The day the arrows are on. The month shown is its month.
  const [cursor, setCursor] = useState(() => clampDay(end ?? start ?? now, min, max));
  const [hover, setHover] = useState<string>();
  const grid = useRef<HTMLTableElement>(null);
  const follow = useRef(false);
  const titleId = useId();

  useLayoutEffect(() => {
    if (follow.current) grid.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
    follow.current = false;
  }, [cursor]);

  const move = (day: string, focus = true) => {
    follow.current = focus;
    setHover(undefined);
    setCursor(clampDay(day, min, max));
  };

  const first = weekStart(locale);
  const month = startOfMonth(cursor);
  const next = addMonths(month, 1);
  const hasPrevious = !min || month > min;
  const hasNext = !max || next <= max;
  // A disabled button drops the focus: on the last month it goes to the days.
  const turn = (n: number) => {
    const target = addMonths(month, n);
    move(addMonths(cursor, n), n < 0 ? !!min && target <= min : !!max && addMonths(target, 1) > max);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const week = startOfWeek(cursor, first);
    const to = {
      ArrowLeft: () => addDays(cursor, -rtl),
      ArrowRight: () => addDays(cursor, rtl),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => week,
      End: () => addDays(week, 6),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1),
    }[event.key];
    if (!to || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    move(to());
  };

  const other = end ?? hover ?? cursor;
  const [from, to] = start ? (start <= other ? [start, other] : [other, start]) : [];
  const weeks = monthGrid(month, first);
  // Three or four letters fit over a day. Some languages have no such short form.
  const names = weeks[0].map((day) => formatDay(day, locale, { weekday: "short" }));
  const weekday = names.some((name) => name.length > 4) ? "narrow" : "short";
  const number = new Intl.NumberFormat(locale);

  return (
    <div className="oi-calendar" dir={direction(locale)}>
      <div className="oi-calendar-head">
        <div id={titleId} className="oi-calendar-title" aria-live="polite">
          {formatDay(month, locale, { month: "long", year: "numeric" })}
        </div>
        <Button variant="ghost" size="small" icon={<ChevronLeft className="oi-flip" />} aria-label="Previous month" disabled={!hasPrevious} onClick={() => turn(-1)} />
        <Button variant="ghost" size="small" icon={<ChevronRight className="oi-flip" />} aria-label="Next month" disabled={!hasNext} onClick={() => turn(1)} />
      </div>
      <table ref={grid} role="grid" aria-labelledby={titleId} className="oi-calendar-grid" onKeyDown={onKeyDown} onMouseLeave={() => setHover(undefined)}>
        <thead>
          <tr>
            {weeks[0].map((day) => (
              <th key={day} scope="col" abbr={formatDay(day, locale, { weekday: "long" })}>
                {formatDay(day, locale, { weekday })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((day) => {
                const inside = !!from && !!to && day >= from && day <= to;
                const edge = inside && (day === start || day === end);
                return (
                  <td
                    key={day}
                    role="gridcell"
                    aria-selected={inside}
                    data-band={inside && from !== to ? (day === from ? "start" : day === to ? "end" : "middle") : undefined}
                  >
                    <button
                      type="button"
                      className="oi-calendar-day oi-focus"
                      tabIndex={day === cursor ? 0 : -1}
                      disabled={(!!min && day < min) || (!!max && day > max)}
                      aria-label={formatDay(day, locale, { dateStyle: "full" })}
                      aria-current={day === now ? "date" : undefined}
                      data-selected={edge ? "" : undefined}
                      data-outside={day.slice(0, 7) !== month.slice(0, 7) ? "" : undefined}
                      onMouseEnter={() => setHover(day)}
                      onClick={() => {
                        move(day);
                        onPick(day);
                      }}
                    >
                      {number.format(Number(day.slice(8)))}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
