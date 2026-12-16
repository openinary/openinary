import { cx } from "./cx";
import { formatDelta } from "./format-delta";

export interface StatProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** What is measured. */
  label: React.ReactNode;
  /** The figure, already formatted: `48,210`. */
  value: React.ReactNode;
  /** After the figure, smaller: `GB`, `of 100 GB`. */
  unit?: React.ReactNode;
  /** The change since the last period, as a ratio: `0.12` is +12%. Leave it out when there is nothing to compare. */
  delta?: number;
  /** The direction that is good news: `up` for cache hits, `down` for errors. Colors the change; without it the change is gray. */
  better?: "up" | "down";
  /** Under the figure: the period, or what it is made of. A `Meter` also fits. */
  hint?: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** One figure with its name. Put several in a `StatGroup`. */
export function Stat({ label, value, unit, delta, better, hint, className, ...props }: StatProps) {
  const change = formatDelta(delta);
  const good = better && change && change.direction !== "flat" ? change.direction === better : undefined;
  return (
    <div {...props} className={cx("oi-stat oi-root", className)}>
      <div className="oi-stat-label">{label}</div>
      <div className="oi-stat-row">
        <span className="oi-stat-value">{value}</span>
        {unit != null && <span className="oi-stat-unit">{unit}</span>}
      </div>
      {change && (
        <div className="oi-stat-delta" data-good={good}>
          {change.text}
        </div>
      )}
      {hint != null && <div className="oi-stat-hint">{hint}</div>}
    </div>
  );
}

export interface StatGroupProps extends React.ComponentProps<"div"> {
  /** `Stat`s, the one that matters most first. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** Figures side by side in one card. They wrap when there is no room. */
export function StatGroup({ className, ...props }: StatGroupProps) {
  return <div {...props} className={cx("oi-stat-group", className)} />;
}
