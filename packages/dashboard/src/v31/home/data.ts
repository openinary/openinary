/**
 * The Home's data as both products hand it over, and the pure parts: day
 * series, counts and the activity feed's sentences. No React here, so the
 * rules can be checked under plain node (test/home-data.test.ts).
 */

export type Query<T> = { data: T | undefined; isError: boolean; refetch: () => unknown };

export interface HomeSummary {
  /** Deliveries at any granularity (hours, days), epoch ms, at least 60 days back. */
  deliveries: { t: number; n: number }[] | null;
  /** New derivatives over the last 30 days; null when unavailable. */
  transformations30: number | null;
  /** The files delivered most over 30 days; null when the count is unavailable. */
  top: { bucket: string; path: string; n: number }[] | null;
  failedJobs: { count: number; last: number | null };
  unreachable: { id: string; name: string; since: number }[];
}

export type ActorKind = "user" | "agent" | "key" | "app" | "system";
export interface HomeEvent {
  id: string | number;
  t: number;
  actor: { id: string | null; name: string; kind: ActorKind };
  action: string;
  target: string;
  count: number;
  bucket: string;
}

export const DAY_MS = 86_400_000;

/** Local midnight of `t`. */
export const dayOf = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/**
 * The last `days` local days, today last, each with its total, and the total
 * of the `days` before them (null when there was nothing then).
 */
export function daySeries(points: { t: number; n: number }[], days = 30, now = Date.now()) {
  const today = dayOf(now);
  const starts = Array.from({ length: days }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (days - 1 - i));
    return d.getTime();
  });
  const first = starts[0];
  const prevStart = new Date(first);
  prevStart.setDate(prevStart.getDate() - days);
  const index = new Map(starts.map((s, i) => [s, i]));
  const values = starts.map(() => 0);
  let prev = 0;
  for (const p of points) {
    if (p.t >= first) {
      const i = index.get(dayOf(p.t));
      if (i !== undefined) values[i] += p.n;
    } else if (p.t >= prevStart.getTime()) prev += p.n;
  }
  const total = values.reduce((a, b) => a + b, 0);
  return { starts, values, total, prev: prev > 0 ? prev : null };
}

/** "+12%", "-4%", or null when there is nothing to compare with. */
export function change(total: number, prev: number | null): string | null {
  if (!prev) return null;
  const pct = Math.round(((total - prev) / prev) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}

/** 1,284 under ten thousand; 70.8K, 1.3M above. */
export function fmtCount(n: number): string {
  if (n >= 1e6) return `${trim(n / 1e6)}M`;
  if (n >= 1e4) return `${trim(n / 1e3)}K`;
  return Math.round(n).toLocaleString("en-US");
}
/** 3.4K, 18.4K: what the "Most delivered" column and the chart's ticks show. */
export function fmtShort(n: number): string {
  if (n >= 1e6) return `${trim(n / 1e6)}M`;
  if (n >= 1e3) return `${trim(n / 1e3)}K`;
  return String(Math.round(n));
}
const trim = (v: number) => (v >= 100 ? Math.round(v).toString() : v.toFixed(1).replace(/\.0$/, ""));

/** [value, unit] for a byte count: ["48.2", "GB"]. */
export function sizeParts(bytes: number): [string, string] {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return [i === 0 ? String(v) : v >= 100 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, ""), units[i]];
}

/** "12 Nov", or "12 Nov 2025" outside the current year. */
export function shortDate(t: number, now = Date.now()) {
  const d = new Date(t);
  const same = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(same ? {} : { year: "numeric" }) });
}

/** "Just now", "12 min ago", "2 h ago", "Yesterday", "1 Dec": the prototype's times. */
export function ago(t: number, now = Date.now()) {
  const min = Math.floor((now - t) / 60_000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  if (dayOf(t) === dayOf(now)) return `${Math.floor(min / 60)} h ago`;
  if (dayOf(t) === dayOf(now - DAY_MS)) return "Yesterday";
  return shortDate(t, now);
}

const base = (path: string) => path.slice(path.lastIndexOf("/") + 1) || path;
const parent = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

/** The feed's sentence, without its actor: "uploaded 12 files to campaign-2026". */
export function eventText(e: Pick<HomeEvent, "action" | "target" | "count">, workspace: string): string {
  const name = base(e.target);
  switch (e.action) {
    case "upload": {
      if (e.count <= 1) return `uploaded ${name}`;
      const dir = parent(e.target);
      return `uploaded ${e.count} files${dir ? ` to ${base(dir)}` : ""}`;
    }
    case "delete":
      return `deleted ${name}`;
    case "rename":
      return `renamed a file to ${name}`;
    case "move": {
      const dir = parent(e.target);
      return dir ? `moved ${name} to ${base(dir)}` : `moved ${name} to All assets`;
    }
    case "copy":
      return `copied ${name}`;
    case "folder.create":
      return `created the folder ${name}`;
    case "folder.delete":
      return `deleted the folder ${name}`;
    case "key.create":
      return `created the API key ${e.target}`;
    case "key.revoke":
      return `revoked the API key ${e.target}`;
    case "member.join":
      return `joined ${e.target || workspace}`;
    case "member.remove":
      return `removed ${e.target}`;
    case "bucket.create":
      return `added the bucket ${e.target}`;
    case "bucket.connect":
      return `connected the bucket ${e.target}`;
    case "bucket.disconnect":
      return e.target ? `disconnected the bucket ${e.target}` : "disconnected a bucket";
    default:
      return e.action;
  }
}

/** Who did it, as the line starts: people by first name, the rest whole. */
export const actorLabel = (a: HomeEvent["actor"]) =>
  a.kind === "user" ? a.name.trim().split(/\s+/)[0] || a.name : a.name;

/** A y axis that reads well: 0, half, top, with the top a round number. */
export function niceMax(max: number): number {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 2.5, 4, 5, 6, 8, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}
