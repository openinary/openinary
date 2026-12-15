"use client";

import { Slider as Base } from "@base-ui/react/slider";
import { cx } from "./cx";

export interface SliderProps<Value extends number | readonly number[] = number>
  extends Omit<Base.Root.Props<Value>, "className" | "render" | "style" | "children" | "orientation" | "thumbAlignment" | "largeStep"> {
  /** Writes the value after the track. */
  showValue?: boolean;
  /** What each end of a range is, for screen readers: `["Start", "End"]`. */
  thumbLabels?: readonly string[];
  /** Width, margin and position only. */
  className?: string;
}

/** A number picked by eye, between two limits. Give it an array of two for a range. */
export function Slider<Value extends number | readonly number[] = number>({
  showValue = true,
  thumbLabels = ["From", "To"],
  className,
  ...props
}: SliderProps<Value>) {
  const { min = 0, max = 100, step = 1, format, locale } = props;
  const range = Array.isArray(props.value ?? props.defaultValue);
  // The widest text it can show: the track keeps its length while the thumb moves.
  const text = new Intl.NumberFormat(locale, format);
  const chars = Math.max(text.format(min).length, text.format(max).length);
  return (
    <Base.Root {...props} largeStep={step * 10} thumbAlignment="edge" className={cx("oi-slider oi-root", className)}>
      <Base.Control className="oi-slider-control">
        <Base.Track className="oi-slider-track">
          <Base.Indicator className="oi-slider-fill" />
          {(range ? [0, 1] : [0]).map((i) => (
            <Base.Thumb key={i} index={i} getAriaLabel={range ? (index) => thumbLabels[index] : undefined} className="oi-slider-thumb" />
          ))}
        </Base.Track>
      </Base.Control>
      {showValue && (
        <Base.Value dir="auto" className="oi-slider-value" style={{ minWidth: `${range ? chars * 2 + 3 : chars}ch` }}>
          {(formatted) => formatted.join(" to ")}
        </Base.Value>
      )}
    </Base.Root>
  );
}
