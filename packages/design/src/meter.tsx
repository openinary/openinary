"use client";

import { Meter as Base } from "@base-ui/react/meter";
import { cx } from "./cx";
import { meterLevel } from "./meter-level";

export interface MeterProps extends Omit<Base.Root.Props, "className" | "render" | "children" | "min" | "format" | "locale" | "getAriaValueText" | "aria-valuetext"> {
  /** What is measured: "Storage". */
  label: React.ReactNode;
  /** Keeps the label and the value for screen readers only, when a table or a `Stat` already shows them. */
  hideLabel?: boolean;
  /** How much is used. It can go past `max`. */
  value: number;
  /** The limit, in the same unit. */
  max?: number;
  /** The value in words: "82 GB of 100 GB". A percentage when left out. */
  valueText?: string;
  /** `limit` turns amber from 90% and red past the limit. `share` stays blue: a part of a whole is not a warning. */
  kind?: "limit" | "share";
  /** Width, margin and position only. */
  className?: string;
}

/** How much of a known quantity is used. */
export function Meter({ label, hideLabel, value, max = 100, valueText, kind = "limit", className, ...props }: MeterProps) {
  const { percent, level } = meterLevel(value, max);
  const text = valueText ?? `${Math.round(percent)}%`;
  return (
    <Base.Root
      {...props}
      // The bar stops at the limit, for assistive technology too: the text says the rest.
      value={percent}
      aria-valuetext={level === "over" ? `${text}, over the limit` : text}
      className={cx("oi-meter oi-root", className)}
      data-level={kind === "limit" ? level : "share"}
    >
      <div className={hideLabel ? "oi-sr-only" : "oi-meter-head"}>
        <Base.Label className="oi-meter-label">{label}</Base.Label>
        <span className="oi-meter-value" aria-hidden>
          {text}
        </span>
      </div>
      <Base.Track className="oi-meter-track">
        <Base.Indicator className="oi-meter-fill" data-empty={value > 0 ? undefined : ""} />
      </Base.Track>
    </Base.Root>
  );
}
