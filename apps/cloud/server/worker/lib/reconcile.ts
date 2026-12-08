// The daily check that Axiom's delivery log and Autumn's meter agree on how
// many CDN requests each account was charged. Pure: the queries live in
// worker/reconcile.ts, so every rule here runs under plain node
// (reconcile.test.ts).
//
// Why they can disagree at all, and in which direction:
// - Autumn above Axiom: rows never reached Axiom (outbox overflowed, a batch
//   refused for good). The customer was billed for lines they cannot see.
// - Axiom above Autumn: UsageMeter's track() failed and is deliberately not
//   retried (not idempotent), so we delivered without billing.
// - Either way, a little: the two stamp time differently. Axiom carries the
//   delivery's own time; Autumn the moment the flush reported it, up to a
//   minute later (FLUSH_INTERVAL_MS). The last minute of a day lands in the
//   next one on Autumn's side - hence a tolerance rather than equality.

export const DAY_MS = 86_400_000;

/** Differences up to this many requests are timing, not a fault... */
export const TOLERANCE_ABS = 10;
/** ...or up to this share of the larger side, for high-volume accounts. */
export const TOLERANCE_RATIO = 0.005;

export type AccountCount = { cdn: number; lines: number };

export type Mismatch = {
  userId: string;
  axiom: number;
  autumn: number;
  /** axiom - autumn: positive means delivered but not billed. */
  diff: number;
};

export type ReconcileReport = {
  /** The UTC day checked, YYYY-MM-DD. */
  day: string;
  accounts: number;
  axiomTotal: number;
  autumnTotal: number;
  /** Largest absolute difference first. */
  mismatches: Mismatch[];
};

export function withinTolerance(axiom: number, autumn: number): boolean {
  const allowed = Math.max(
    TOLERANCE_ABS,
    Math.ceil(Math.max(axiom, autumn) * TOLERANCE_RATIO),
  );
  return Math.abs(axiom - autumn) <= allowed;
}

/** The UTC day [start, end) containing `at`, and its label. */
export function utcDay(at: number): {
  start: number;
  end: number;
  label: string;
} {
  const start = Math.floor(at / DAY_MS) * DAY_MS;
  return {
    start,
    end: start + DAY_MS,
    label: new Date(start).toISOString().slice(0, 10),
  };
}

/** Parses YYYY-MM-DD as a UTC day, or null. */
export function parseDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const at = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(at) ? null : at;
}

export function compareCounts(
  day: string,
  axiom: Map<string, AccountCount>,
  autumn: Map<string, number>,
): ReconcileReport {
  const ids = new Set([...axiom.keys(), ...autumn.keys()]);
  const mismatches: Mismatch[] = [];
  let axiomTotal = 0;
  let autumnTotal = 0;
  for (const userId of ids) {
    const a = axiom.get(userId)?.cdn ?? 0;
    const b = autumn.get(userId) ?? 0;
    axiomTotal += a;
    autumnTotal += b;
    if (!withinTolerance(a, b))
      mismatches.push({ userId, axiom: a, autumn: b, diff: a - b });
  }
  mismatches.sort(
    (x, y) =>
      Math.abs(y.diff) - Math.abs(x.diff) || x.userId.localeCompare(y.userId),
  );
  return { day, accounts: ids.size, axiomTotal, autumnTotal, mismatches };
}

/** The Telegram message for a report with mismatches, capped at `max` lines. */
export function formatReport(report: ReconcileReport, max = 15): string {
  const lines = [
    `${report.day}: ${report.mismatches.length}/${report.accounts} accounts differ`,
    `Total cdn_requests - Axiom ${report.axiomTotal}, Autumn ${report.autumnTotal}`,
    "",
    ...report.mismatches.slice(0, max).map((m) => {
      const side = m.diff > 0 ? "delivered, not billed" : "billed, not logged";
      return `${m.userId}: Axiom ${m.axiom} / Autumn ${m.autumn} (${m.diff > 0 ? "+" : ""}${m.diff}, ${side})`;
    }),
  ];
  if (report.mismatches.length > max)
    lines.push(`...and ${report.mismatches.length - max} more`);
  return lines.join("\n");
}
