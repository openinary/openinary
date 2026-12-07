"use client";

/** The prototype's chart(): stacked bars over a dashed grid, labels under. */
export type Series = { c: string; hc?: string; v: number[] };

export function BarChart({
  series,
  ymax,
  yt,
  x,
  h = 200,
  hi = -1,
  gap = 6,
  label,
  titles,
  empty,
}: {
  series: Series[];
  ymax: number;
  yt: string[];
  x: string[];
  h?: number;
  /** The bar drawn in each series' highlight colour (today). */
  hi?: number;
  gap?: number;
  label: string;
  /** A tooltip per bar. */
  titles?: string[];
  /** Shown over the plot when there is nothing to draw. */
  empty?: React.ReactNode;
}) {
  const n = series[0]?.v.length ?? 0;
  return (
    <div style={{ position: "relative" }}>
      <div className="chart" style={{ height: h + 22, gridTemplateRows: `${h}px auto` }} role="img" aria-label={label}>
        <div className="y">
          {yt
            .slice()
            .reverse()
            .map((t, k) => (
              <span key={k}>{t}</span>
            ))}
        </div>
        <div className="plot" style={{ gap }}>
          {yt.map((_, k) => (
            <div key={k} className="gl" style={{ bottom: `${(k / (yt.length - 1)) * 100}%` }} />
          ))}
          {Array.from({ length: n }, (_, i) => {
            const tot = series.reduce((a, s) => a + (s.v[i] ?? 0), 0);
            return (
              <div
                key={i}
                className="bar ws-bar"
                skullet-block=""
                title={titles?.[i]}
                style={{ height: `${ymax > 0 ? Math.min(100, (tot / ymax) * 100) : 0}%`, ["--i" as string]: i }}
              >
                {series.map((s, k) =>
                  s.v[i] ? (
                    <i key={k} style={{ flex: s.v[i] / (tot || 1), background: i === hi && s.hc ? s.hc : s.c }} />
                  ) : null,
                )}
              </div>
            );
          })}
        </div>
        <div className="x">
          {x.map((t, k) => (
            <span key={k}>{t}</span>
          ))}
        </div>
      </div>
      {empty && (
        <div className="ws-chart-empty">
          <span className="badge" style={{ background: "var(--card)" }}>
            {empty}
          </span>
        </div>
      )}
    </div>
  );
}

/** A round top for the y axis in 3 steps, labelled with `fmt` (prototype axis()). */
export function axis(max: number, fmt: (v: number) => string) {
  const raw = Math.max(max * 1.12, 1e-9) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const labels = () => [0, 1, 2, 3].map((k) => (k ? fmt(step * k) : "0"));
  // A formatter that rounds (counts, minutes) would print "1, 1, 2": widen the step.
  for (let i = 0; i < 8 && new Set(labels()).size < 4; i++) step *= 2;
  return { ymax: step * 3, yt: labels() };
}

/** Five evenly spaced labels out of `labels` (first and last included). */
export function ticks(labels: string[], count = 5): string[] {
  if (labels.length <= count) return labels;
  return Array.from({ length: count }, (_, k) => labels[Math.round((k * (labels.length - 1)) / (count - 1))]);
}
