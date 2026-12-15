"use client";

import { useState } from "react";
import { SkeletonBox } from "skullet/react";
import { Badge } from "./badge";
import { cx } from "./cx";
import { formatBucket, labelled, numbers, ticks } from "./scale";
import { Spinner } from "./spinner";

/** A data token by its number, or a status when the series is one: refused requests are `danger`. */
export type ChartColor = 1 | 2 | 3 | 4 | 5 | 6 | "success" | "warning" | "danger";

export interface ChartSeries {
  /** Its name in `values`. */
  key: string;
  /** Its name in the legend and the tooltip. */
  label: string;
  /** Set it when series can be hidden, so the others keep their color. */
  color?: ChartColor;
}

export interface ChartBucket {
  /** The start of the bucket: `2026-12` for a month, `2026-12-15` for a day, `2026-12-15T14:00` for an hour. */
  date: string;
  /** Written in place of the date: "Today". */
  label?: string;
  /** One number per series. A missing one is 0. */
  values: Record<string, number>;
}

export interface ChartProps extends Omit<React.ComponentProps<"figure">, "children"> {
  /** What is counted, and over what: "Deliveries per day". It names the chart for screen readers. */
  label: string;
  /** One entry per bucket, the oldest first, with no hole: a day with nothing is a day at 0. */
  data: ChartBucket[];
  /** What is drawn, from the bottom of the stack. Six at most. */
  series: ChartSeries[];
  /** `bar` for amounts per bucket, stacked when there are several series. With one, the last bucket is in the accent and the past is lighter. `line` and `area` for a level that goes up and down. */
  type?: "bar" | "line" | "area";
  /** The height of the plot in pixels, without the dates and the legend. */
  height?: number;
  /** How values are written, as `Intl.NumberFormat` options: `{ style: "currency", currency: "USD" }`. */
  format?: Intl.NumberFormatOptions;
  /** The language of the dates and the numbers. Without it, dates are written as in the dashboard, "15 Dec", and numbers as in "1,234.5". */
  locale?: string;
  /** The first load shows a skeleton. Later ones keep the chart, dimmed. */
  loading?: boolean;
  /** Shown over the empty axes when every value is 0. */
  empty?: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

const paint = (color: ChartColor) => ({ "--_series": typeof color === "number" ? `var(--oi-data-${color})` : `var(--oi-${color})` }) as React.CSSProperties;

const TODAY = { "--_series": "var(--oi-accent)" } as React.CSSProperties;
const QUIET = { "--_series": "var(--oi-data-quiet)" } as React.CSSProperties;

/** Amounts over time. It fills its container and draws no card around itself. */
export function Chart({
  label,
  data,
  series,
  type = "bar",
  height = 160,
  format,
  locale,
  loading,
  empty = "Nothing yet",
  className,
  ...props
}: ChartProps) {
  // The bucket the pointer or the arrow keys are on.
  const [active, setActive] = useState<{ index: number; keys?: boolean } | null>(null);

  const n = data.length;
  const value = (i: number, key: string) => Math.max(0, data[i].values[key] || 0);
  const total = (i: number) => series.reduce((sum, s) => sum + value(i, s.key), 0);
  const peak = Math.max(0, ...data.map((_, i) => (type === "bar" ? total(i) : Math.max(0, ...series.map((s) => value(i, s.key))))));
  const whole = data.every((b) => series.every((s) => Number.isInteger(b.values[s.key] ?? 0)));
  const scale = ticks(peak, { count: height < 120 ? 2 : 4, whole });
  const top = scale[scale.length - 1];
  const y = (v: number) => height - (v / top) * height;
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const { full, axis } = numbers(locale ?? "en-US", format);
  const colored = series.map((s, i) => ({ ...s, style: paint(s.color ?? (((i % 6) + 1) as ChartColor)) }));
  // One series: today stands out, the past is behind it.
  const quiet = type === "bar" && series.length === 1 && !series[0].color;
  const dated = (i: number, long?: boolean) => data[i].label ?? formatBucket(data[i].date, locale ?? "en-GB", long);
  const shown = labelled(n);
  const first = loading && !peak;
  const on = active && active.index < n && peak ? active.index : null;

  const move = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setActive({ index: Math.min(n - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * n))) });
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape" && active) return setActive(null);
    const at = active?.index ?? n;
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: n - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setActive({ index: Math.min(n - 1, Math.max(0, to)), keys: true });
  };

  return (
    <figure {...props} aria-label={label} aria-busy={loading || undefined} className={cx("oi-chart oi-root", className)} data-type={type}>
      {/* Time goes left to right in every language. */}
      <div className="oi-chart-frame" dir="ltr" style={{ "--_gap": n <= 7 ? "14px" : n <= 16 ? "7px" : "3px" } as React.CSSProperties}>
        <div className="oi-chart-y" aria-hidden>
          {[...scale].reverse().map((v) => (
            <span key={v}>{peak ? axis(v, top) : v === 0 && !first ? axis(0, 0) : ""}</span>
          ))}
        </div>

        <div
          className="oi-chart-plot oi-focus"
          style={{ height }}
          {...(peak > 0 && {
            role: "group",
            "aria-label": `${label}. Use the left and right arrows to read each value.`,
            tabIndex: 0,
            onPointerMove: move,
            onPointerDown: move,
            // A finger that lifts leaves the tooltip: the next tap elsewhere closes it.
            onPointerLeave: (event: React.PointerEvent) => event.pointerType === "mouse" && setActive(null),
            onBlur: () => setActive(null),
            onKeyDown,
          })}
        >
          <svg width="100%" height={height} aria-hidden>
            {scale.map((v) => (
              <line key={v} className="oi-chart-grid" data-base={v === 0 ? "" : undefined} x1="0" x2="100%" y1={y(v)} y2={y(v)} />
            ))}
            {on !== null && type === "bar" && <rect className="oi-chart-band" x={`${(on / n) * 100}%`} width={`${100 / n}%`} height={height} />}
            {on !== null && type !== "bar" && <line className="oi-chart-cross" x1={`${x(on)}%`} x2={`${x(on)}%`} y1="0" y2={height} />}

            {peak > 0 && type === "bar" && data.map((bucket, i) => <Bar key={bucket.date} x={`${(i / n) * 100}%`} width={`${100 / n}%`} parts={colored.map((s) => ({ style: quiet ? (i < n - 1 ? QUIET : TODAY) : s.style, value: value(i, s.key) }))} y={y} height={height} />)}

            {peak > 0 && type !== "bar" && (
              // Stretched to the width, which React never needs to know. The stroke does not stretch.
              <svg width="100%" height={height} viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" overflow="visible">
                {colored.map((s) => {
                  const line = data.map((_, i) => `${x(i)},${y(value(i, s.key))}`).join("L");
                  return (
                    <g key={s.key} style={s.style}>
                      {type === "area" && <path className="oi-chart-area" d={`M${x(0)},${height}L${line}L${x(n - 1)},${height}Z`} />}
                      <path className="oi-chart-line" d={`M${line}`} />
                    </g>
                  );
                })}
              </svg>
            )}
            {peak > 0 && type !== "bar" && (on !== null || n === 1) &&
              colored.map((s) => <circle key={s.key} className="oi-chart-dot" style={s.style} cx={`${x(on ?? 0)}%`} cy={y(value(on ?? 0, s.key))} r="4" />)}
          </svg>

          {first ? (
            <div className="oi-chart-wait">
              {Array.from({ length: Math.min(n || 14, 30) }, (_, i) => (
                <SkeletonBox key={i} height={`${30 + ((i * 37) % 55)}%`} />
              ))}
            </div>
          ) : (
            !peak && (
              <div className="oi-chart-empty">
                <Badge>{empty}</Badge>
              </div>
            )
          )}
          {loading && !first && <Spinner className="oi-chart-spinner" label={`Loading ${label}`} />}

          {on !== null && (
            <div className="oi-chart-tip" aria-hidden data-end={x(on) < 12 ? "first" : x(on) > 88 ? "last" : undefined} style={{ "--_x": `${x(on)}%` } as React.CSSProperties}>
              {/* As they are stacked: the top one first. */}
              {(type === "bar" ? [...colored].reverse() : colored).map((s) => (
                <div key={s.key} className="oi-chart-tip-row">
                  {series.length > 1 && <i className="oi-chart-key" style={s.style} />}
                  <b>{full(value(on, s.key))}</b>
                  {series.length > 1 && <span>{s.label}</span>}
                </div>
              ))}
              {type === "bar" && series.length > 1 && (
                <div className="oi-chart-tip-row" data-total="">
                  <b>{full(total(on))}</b>
                  <span>Total</span>
                </div>
              )}
              <div className="oi-chart-tip-date">{dated(on, true)}</div>
            </div>
          )}
        </div>

        <div className="oi-chart-x" aria-hidden data-many={n > 7 ? "" : undefined}>
          {shown.map((i, k) => (
            <span
              key={i}
              // Every other one goes when there is no room, never the last.
              data-minor={shown.length > 4 && (shown.length - 1 - k) % 2 ? "" : undefined}
              data-end={n > 1 && i === 0 ? "first" : n > 1 && i === n - 1 ? "last" : undefined}
              style={{ "--_x": `${x(i)}%` } as React.CSSProperties}
            >
              {dated(i)}
            </span>
          ))}
        </div>
      </div>

      {series.length > 1 && (
        <ul className="oi-chart-legend">
          {colored.map((s) => (
            <li key={s.key}>
              <i className="oi-chart-key" style={s.style} />
              {s.label}
            </li>
          ))}
        </ul>
      )}

      <span className="oi-sr-only" role="status">
        {first ? `Loading ${label}` : on !== null && active?.keys ? `${dated(on, true)}: ${series.map((s) => `${s.label} ${full(value(on, s.key))}`).join(", ")}` : ""}
      </span>
      {peak > 0 && (
        <div className="oi-sr-only">
          <table>
            <caption>{label}</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                {series.map((s) => (
                  <th key={s.key} scope="col">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((bucket, i) => (
                <tr key={bucket.date}>
                  <th scope="row">{dated(i, true)}</th>
                  {series.map((s) => (
                    <td key={s.key}>{full(value(i, s.key))}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  );
}

/** One column: the parts on top of each other, and a round top on the last one. */
function Bar({ x, width, parts, y, height }: { x: string; width: string; parts: { style: React.CSSProperties; value: number }[]; y: (v: number) => number; height: number }) {
  const drawn = parts.filter((part) => part.value > 0);
  let sum = 0;
  return (
    <svg x={x} width={width} height={height}>
      {drawn.map((part, i) => {
        const bottom = y(sum);
        sum += part.value;
        // Something is never drawn as nothing.
        const h = Math.max(2, bottom - y(sum));
        const last = i === drawn.length - 1;
        return (
          // The box cuts the bottom of a taller rounded bar, which leaves a round top only.
          <svg key={i} y={bottom - h} width="100%" height={h} style={part.style}>
            <rect className="oi-chart-bar" height={last ? h + 4 : h} data-top={last ? "" : undefined} />
          </svg>
        );
      })}
    </svg>
  );
}
