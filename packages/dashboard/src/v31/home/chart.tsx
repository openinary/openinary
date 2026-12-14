"use client";

/**
 * The prototype's chart() as React: one bar per day, today in the accent,
 * a dashed grid, and a tooltip with the day's count on hover or arrow keys.
 */
import { useState } from "react";

import { cx } from "../primitives";
import { fmtShort, niceMax, shortDate } from "./data";

export function DayChart({
  starts,
  values,
  refused,
  h = 120,
  empty,
}: {
  starts: number[];
  values: number[];
  /** Requests refused at a plan limit, per day like `values`: stacked on top in red. */
  refused?: number[];
  h?: number;
  /** Nothing delivered yet: flat bars under a note. */
  empty?: React.ReactNode;
}) {
  const [hi, setHi] = useState<number | null>(null);
  const n = values.length;
  const max = Math.max(0, ...values.map((v, i) => v + (refused?.[i] ?? 0)));
  const top = niceMax(max);
  const yt = max ? ["0", fmtShort(top / 2), fmtShort(top)] : ["0", "", ""];
  const total = values.reduce((a, b) => a + b, 0);
  const tipAlign = hi === null ? "" : hi < 3 ? "l" : hi > n - 4 ? "r" : "";

  return (
    <div style={{ position: "relative" }}>
      <div className="chart" style={{ height: h + 22, gridTemplateRows: `${h}px auto` }}>
        <div className="y">
          {yt
            .slice()
            .reverse()
            .map((t, i) => (
              <span key={i}>{t}</span>
            ))}
        </div>
        <div
          className="plot hm-plot"
          style={{ gap: 3 }}
          role="img"
          aria-label={`${total.toLocaleString("en-US")} deliveries over ${n} days`}
          tabIndex={max ? 0 : -1}
          onMouseLeave={() => setHi(null)}
          onBlur={() => setHi(null)}
          onFocus={() => setHi((v) => v ?? n - 1)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setHi((v) => Math.max(0, (v ?? n) - 1));
            else if (e.key === "ArrowRight") setHi((v) => Math.min(n - 1, (v ?? -1) + 1));
            else return;
            e.preventDefault();
          }}
        >
          {[0, 1, 2].map((k) => (
            <div key={k} className="gl" style={{ bottom: `${k * 50}%` }} />
          ))}
          {values.map((v, i) => (
            <div key={starts[i]} className={cx("hm-col", hi === i && "on")} onMouseEnter={() => max && setHi(i)}>
              <div className="bar" style={{ height: `${((v + (refused?.[i] ?? 0)) / top) * 100}%` }}>
                {!!v && <i style={{ flex: v, background: i === n - 1 ? "var(--acc)" : "var(--bar)" }} />}
                {!!refused?.[i] && <i className="hm-refused" style={{ flex: refused[i] }} />}
              </div>
            </div>
          ))}
          {hi !== null && (
            <div className={cx("hm-tip", tipAlign)} style={{ left: `${((hi + 0.5) / n) * 100}%` }} aria-live="polite">
              <b className="num">{values[hi].toLocaleString("en-US")}</b>
              {!!refused?.[hi] && <span className="num">{refused[hi].toLocaleString("en-US")} refused</span>}
              <span>{hi === n - 1 ? "Today" : shortDate(starts[hi])}</span>
            </div>
          )}
        </div>
        <div className="x">
          <span>{shortDate(starts[0])}</span>
          <span>Today</span>
        </div>
      </div>
      {empty && (
        <div className="hm-chart-note">
          <span className="badge" style={{ background: "var(--card)" }}>
            {empty}
          </span>
        </div>
      )}
    </div>
  );
}
