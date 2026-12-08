// The customer's request log (Settings > Activity > Logs), read from the
// Axiom delivery dataset (worker/axiom.ts): filters, pages and CSV. Pure, so
// every rule below runs under plain node (activity-query.test.ts).
//
// Every value the customer controls ends up inside an APL string, so each one
// is validated against a closed alphabet first: nothing that could close the
// string ("), escape it (\) or start a new statement ever reaches the query.
// The account itself comes from the session, never from the request.

import { z } from "zod";
import type { CacheOutcome, DeliveryKind } from "./delivery-log.js";

export const ACTIVITY_PERIODS = { "24h": 1, "7d": 7, "30d": 30 } as const;
export type ActivityPeriod = keyof typeof ACTIVITY_PERIODS;

/** How far back the log reaches: the longest period. The dataset keeps a little more (35 days). */
export const ACTIVITY_RETENTION_DAYS = 30;

/** Rows per page of the table. */
export const PAGE_SIZE = 100;
/** Rows per Axiom query while building a CSV, and the most one CSV holds. */
export const EXPORT_BATCH = 5_000;
export const EXPORT_MAX_ROWS = 100_000;

const DAY_MS = 86_400_000;

// Letters, digits and what real paths and transformations use. No quote, no
// backslash, no line break: see the header comment.
const SEARCH = /^[A-Za-z0-9 ._~\-/,%@+=:()!*]*$/;
const ID = /^[A-Za-z0-9_-]{1,80}$/;

export const activityFilters = z.object({
  period: z.enum(["24h", "7d", "30d"]).default("24h"),
  status: z.enum(["any", "ok", "4xx", "5xx"]).default("any"),
  cache: z.enum(["HIT", "MISS", "ORIGINAL"]).nullable().default(null),
  bucketId: z.string().regex(ID).nullable().default(null),
  search: z
    .string()
    .trim()
    .max(120)
    .regex(SEARCH, "Search can't contain quotes or backslashes")
    .nullable()
    .default(null),
});
export type ActivityFilters = z.infer<typeof activityFilters>;

/** Where the next page starts: the last row shown, (time, event id). */
export type Cursor = { t: number; id: string };

const EVENT_ID = /^[0-9]{1,16}-[pq][0-9]{1,5}$/;

export function encodeCursor(cursor: Cursor): string {
  return btoa(JSON.stringify([cursor.t, cursor.id])).replace(/=+$/, "");
}

/** The cursor, or null for anything that isn't one this module made. */
export function decodeCursor(value: string | null | undefined): Cursor | null {
  if (!value) return null;
  try {
    const [t, id] = JSON.parse(atob(value)) as unknown[];
    if (
      typeof t !== "number" ||
      !Number.isSafeInteger(t) ||
      typeof id !== "string" ||
      !EVENT_ID.test(id)
    )
      return null;
    return { t, id };
  } catch {
    return null;
  }
}

/** The time window a period covers, ending now. */
export function periodRange(
  period: ActivityPeriod,
  now = Date.now(),
): { start: number; end: number } {
  return { start: now - ACTIVITY_PERIODS[period] * DAY_MS, end: now };
}

const iso = (ms: number) => new Date(ms).toISOString();

/**
 * One page (or one export batch) of an account's deliveries, newest first.
 * Rows are ordered by (time, event id) so the cursor is exact even when
 * several deliveries share a millisecond; `take` asks for one row more than
 * shown, which is how the caller knows there is a next page.
 */
export function deliveriesApl(input: {
  dataset: string;
  userId: string;
  filters: ActivityFilters;
  range: { start: number; end: number };
  cursor: Cursor | null;
  take: number;
}): string {
  const { dataset, userId, filters, range, cursor, take } = input;
  if (!ID.test(userId)) throw new Error("Unexpected account id");
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(dataset))
    throw new Error("Unexpected dataset name");
  const lines = [
    `['${dataset}']`,
    `| where _time >= datetime(${iso(range.start)}) and _time <= datetime(${iso(range.end)})`,
    `| where user_id == "${userId}" and quiet == false`,
  ];
  if (filters.status === "ok") lines.push("| where status < 400");
  if (filters.status === "4xx")
    lines.push("| where status >= 400 and status < 500");
  if (filters.status === "5xx") lines.push("| where status >= 500");
  if (filters.cache) lines.push(`| where cache == "${filters.cache}"`);
  if (filters.bucketId)
    lines.push(`| where bucket_id == "${filters.bucketId}"`);
  if (filters.search) lines.push(`| where path contains "${filters.search}"`);
  if (cursor) {
    lines.push(
      `| where _time < datetime(${iso(cursor.t)}) or (_time == datetime(${iso(cursor.t)}) and event_id < "${cursor.id}")`,
    );
  }
  lines.push(
    "| order by _time desc, event_id desc",
    `| take ${Math.max(1, Math.min(take, EXPORT_BATCH + 1))}`,
    "| project _time, event_id, bucket_id, path, kind, cache, status, cdn_requests",
  );
  return lines.join("\n");
}

/** A delivery as the Activity tab reads it: DeliveryEvent's keys, plus the row's id. */
export type ActivityDelivery = {
  id: string;
  t: number;
  b: string;
  p: string;
  k: DeliveryKind;
  c: CacheOutcome;
  s: number;
  cdn: 0 | 1;
  img: 0;
};

/**
 * Axiom rows to deliveries, dropping the copies an outbox resend can leave
 * (same event id). Copies share their time, so they sit next to each other.
 */
export function toDeliveries(
  rows: Record<string, unknown>[],
): ActivityDelivery[] {
  const out: ActivityDelivery[] = [];
  let last = "";
  for (const row of rows) {
    const id = String(row.event_id ?? "");
    if (!id || id === last) continue;
    last = id;
    const t =
      typeof row._time === "number" ? row._time : Date.parse(String(row._time));
    if (!Number.isFinite(t)) continue;
    out.push({
      id,
      t,
      b: String(row.bucket_id ?? ""),
      p: String(row.path ?? ""),
      k: (row.kind as DeliveryKind) ?? "other",
      c: (row.cache as CacheOutcome) ?? "NONE",
      s: Number(row.status) || 0,
      cdn: Number(row.cdn_requests) === 1 ? 1 : 0,
      img: 0,
    });
  }
  return out;
}

/** A page: what to show, and the cursor of the next one if there is more. */
export function toPage(rows: Record<string, unknown>[], size: number) {
  const all = toDeliveries(rows);
  const deliveries = all.slice(0, size);
  const last = deliveries.at(-1);
  return {
    deliveries,
    nextCursor:
      all.length > size && last
        ? encodeCursor({ t: last.t, id: last.id })
        : null,
  };
}

export const CSV_HEADER = [
  "time_utc",
  "status",
  "url_path",
  "bucket_id",
  "bucket",
  "kind",
  "cache",
  "cdn_requests_billed",
  "event_id",
] as const;

/** RFC 4180, and a leading = + - @ neutralised so a spreadsheet never runs it as a formula. */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvRow(
  d: ActivityDelivery,
  bucketName: (id: string) => string,
): string {
  return [
    new Date(d.t).toISOString(),
    d.s,
    `/t/${d.p}`,
    d.b,
    bucketName(d.b),
    d.k,
    d.c,
    d.cdn,
    d.id,
  ]
    .map(csvCell)
    .join(",");
}
