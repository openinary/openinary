"use client";

/**
 * Settings > Activity (prototype activity(), logDetail()): an overview of
 * deliveries, transformations and video processing by day, and the log of
 * recent requests with one opened beside it (a sheet on smaller screens).
 * Same screen on Cloud and self-hosted; the apps map their data in.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

import { Menu, MenuItem, MenuLabel, MenuSep } from "../../overlays";
import { Badge, Btn, Chip, cx, I, useSlide } from "../../primitives";
import { Drawer } from "../../sheet";
import { useViewport } from "../../viewport";
import { SettingsPage } from "../account/frame";
import { axis, BarChart, ticks } from "./chart";
import { Table } from "./table";
import { copyText, csvStamp, downloadCsv, fmtBytes, fmtCount, utcTime } from "./util";

/** One UTC day. `cost` in dollars, Cloud on a metered plan only. */
export type ActDay = { day: number; deliveries: number; transforms: number; video: number; cost?: number | null };

export type CacheWord = "HIT" | "MISS" | "ORIGINAL" | "NONE";

export type ActLog = {
  id: string;
  /** Epoch ms. */
  t: number;
  status: number;
  /** As requested, from /t/ or /v/ on. */
  path: string;
  file: string;
  transform: string;
  kind: "image" | "video" | "other";
  bucket?: string | null;
  cache?: CacheWord | null;
  size?: number | null;
  ms?: number | null;
  ua?: string | null;
  ref?: string | null;
  rid?: string | null;
  /** The full public URL, to copy and open. */
  url?: string | null;
  /** Cloud: what this request added to the bill. */
  billed?: string | null;
};

/** The Logs tab's filters when the server applies them (Cloud). */
export type LogFilters = {
  period: "24h" | "7d" | "30d";
  status: "any" | "ok" | "4xx" | "5xx";
  cache: "HIT" | "MISS" | "ORIGINAL" | null;
  bucketId: string | null;
  search: string | null;
};

/**
 * Cloud: the log is read from the delivery log page by page, filtered on the
 * server, so it reaches back `retentionDays` and not just the last requests.
 * Without it (self-hosted) the screen filters the `logs` it was given.
 */
export type LogQuery = {
  filters: LogFilters;
  onFilters: (filters: LogFilters) => void;
  buckets: { id: string; name: string }[];
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  /** Every request matching the filters, not only the loaded pages. */
  onExport: () => Promise<void>;
  retentionDays: number;
};

const PERIODS = [
  ["24h", "Last 24 hours"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
] as const;

const SERIES = [
  { k: "deliveries", l: "Deliveries", c: "#4a7de8", hc: "var(--acc2)" },
  { k: "transforms", l: "Image transformations", c: "#f59e0b" },
  { k: "video", l: "Video processing", c: "#14b8a6" },
] as const;
type SeriesKey = (typeof SERIES)[number]["k"];

const DAY = 86_400_000;
// Drawn under the skeletons while loading, never shown. Fixed days, so the server and the browser agree.
const SAMPLE_DAYS: ActDay[] = Array.from({ length: 30 }, (_, i) => ({
  day: Date.UTC(2026, 10, 1) + i * DAY,
  deliveries: 400 + ((i * 37) % 120) * 8,
  transforms: 100 + ((i * 53) % 90) * 3,
  video: 600 + ((i * 29) % 60) * 20,
}));
const SAMPLE_LOGS: ActLog[] = Array.from({ length: 8 }, (_, i) => ({
  id: `sample-${i}`,
  t: Date.UTC(2026, 10, 30, 12, i),
  status: 200,
  path: "/t/w_640,f_auto/sample/photo.jpg",
  file: "photo.jpg",
  transform: "w_640,f_auto",
  kind: "image",
  bucket: "sample-bucket",
  cache: "HIT",
  size: 48_000,
}));
const dayLabel = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const tone = (s: number) => (s >= 500 ? "var(--red)" : s >= 400 ? "var(--amber)" : "var(--green)");
const statusWord = (s: number) => (s === 404 ? "Not found" : s >= 400 ? "Error" : s >= 300 ? "Redirect" : "OK");
const ms = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`);
const usd = (x: number) => (x > 0 && x < 0.01 ? "<$0.01" : `$${x.toFixed(2)}`);
const fmtVideo = (s: number) => (s >= 600 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`);

/** What one transformation parameter did, in words. */
function stepText(p: string): string {
  const [k, ...rest] = p.split("_");
  const v = rest.join("_");
  const words: Record<string, string> = {
    w: `Width ${v} px`,
    h: `Height ${v} px`,
    c: `Crop: ${v}`,
    f: v === "auto" ? "Format chosen from what the browser accepts" : `Converted to ${v.toUpperCase()}`,
    q: v === "auto" ? "Quality chosen automatically" : `Quality ${v}`,
    g: `Gravity: ${v}`,
    ar: `Aspect ratio ${v}`,
    r: `Rounded corners ${v}`,
    rot: `Rotated ${v}°`,
    b: `Background ${v}`,
    bl: `Blur ${v}`,
    dpr: `Pixel ratio ${v}`,
  };
  return words[k] ?? p;
}

export function ActivityScreen({
  cloud,
  days,
  daysLoading,
  daysError,
  onRetryDays,
  buckets,
  bucket,
  onBucket,
  logs,
  logsLoading,
  logsError,
  onRetryLogs,
  limit,
  query,
  onOpenAsset,
  logExportHref,
}: {
  cloud: boolean;
  /** The last 30 days, oldest first, today last. */
  days: ActDay[] | undefined;
  daysLoading: boolean;
  daysError?: string | null;
  onRetryDays?: () => void;
  /** The overview's bucket filter (self-hosted). */
  buckets?: { id: string; name: string }[];
  bucket?: string | null;
  onBucket?: (id: string | null) => void;
  logs: ActLog[] | undefined;
  logsLoading: boolean;
  logsError?: string | null;
  onRetryLogs?: () => void;
  limit: number;
  query?: LogQuery;
  onOpenAsset?: (l: ActLog) => void;
  /** Self-hosted, for those who manage settings: the Log export page. */
  logExportHref?: string;
}) {
  const [tab, setTab] = useState<"overview" | "logs">("overview");
  const tabsRef = useSlide<HTMLDivElement>();
  const [open, setOpen] = useState<string | null>(null);
  // A copied link opens its line: #log=<id>.
  useEffect(() => {
    const m = window.location.hash.match(/^#log=(.+)$/);
    if (m) {
      setTab("logs");
      setOpen(decodeURIComponent(m[1]));
    }
  }, []);

  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    if (tab === "logs" && query) {
      setExporting(true);
      try {
        await query.onExport();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Couldn't export the log");
      } finally {
        setExporting(false);
      }
    } else if (tab === "logs") {
      const rows = (logs ?? []).map((l) => [
        new Date(l.t).toISOString(),
        l.status,
        l.path,
        l.bucket ?? "",
        l.cache ?? "",
        l.size ?? "",
        l.ms ?? "",
        l.ua ?? "",
        l.ref ?? "",
        l.rid ?? "",
      ]);
      if (!rows.length) return toast.error("No request to export yet");
      downloadCsv(`openinary-logs-${csvStamp()}.csv`, ["time_utc", "status", "path", "bucket", "cache", "bytes", "duration_ms", "client", "referrer", "request_id"], rows);
    } else {
      if (!days?.length) return toast.error("Nothing to export yet");
      downloadCsv(
        `openinary-activity-${csvStamp()}.csv`,
        ["day_utc", "deliveries", "image_transformations", "video_processing_seconds", ...(cloud ? ["cost_usd"] : [])],
        days.map((d) => [new Date(d.day).toISOString().slice(0, 10), d.deliveries, d.transforms, Math.round(d.video), ...(cloud ? [d.cost != null ? d.cost.toFixed(4) : ""] : [])]),
      );
    }
  };

  return (
    <SettingsPage
      title="Activity"
      acts={
        <Btn icon="download" disabled={exporting} onClick={() => void exportCsv()}>
          {exporting ? "Exporting…" : "Export CSV"}
        </Btn>
      }
    >
      <div ref={tabsRef} className="tabs" role="tablist">
        <span className="seg-ind" aria-hidden />
        {(["overview", "logs"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={cx(tab === k && "on")} onClick={() => setTab(k)}>
            {k === "overview" ? "Overview" : "Logs"}
          </button>
        ))}
      </div>
      {tab === "overview" ? (
        <Overview {...{ cloud, days, daysLoading, daysError, onRetryDays, buckets, bucket, onBucket }} />
      ) : (
        <Logs {...{ cloud, logs, logsLoading, logsError, onRetryLogs, limit, query, onOpenAsset, logExportHref, open, setOpen }} />
      )}
    </SettingsPage>
  );
}

// ---------- overview ----------

function Overview({
  cloud,
  days,
  daysLoading,
  daysError,
  onRetryDays,
  buckets,
  bucket,
  onBucket,
}: {
  cloud: boolean;
  days: ActDay[] | undefined;
  daysLoading: boolean;
  daysError?: string | null;
  onRetryDays?: () => void;
  buckets?: { id: string; name: string }[];
  bucket?: string | null;
  onBucket?: (id: string | null) => void;
}) {
  const vp = useViewport();
  const [shown, setShown] = useState<Set<SeriesKey>>(new Set(SERIES.map((s) => s.k)));
  const [period, setPeriod] = useState<7 | 30>(30);
  const [by, setBy] = useState<"day" | "week">("day");

  const list = (daysLoading ? SAMPLE_DAYS : (days ?? [])).slice(-period);
  // Weeks: groups of seven days ending today.
  const groups = by === "day" ? list.map((d) => [d]) : chunkFromEnd(list, 7);
  const sum = (g: ActDay[], k: SeriesKey) => g.reduce((a, d) => a + d[k], 0);
  // Each series on the deliveries' scale would flatten the small ones: the
  // chart draws counts, video in minutes.
  const val = (g: ActDay[], k: SeriesKey) => (k === "video" ? sum(g, k) / 60 : sum(g, k));
  const series = SERIES.filter((s) => shown.has(s.k)).map((s) => ({ c: s.c, hc: "hc" in s ? s.hc : undefined, v: groups.map((g) => val(g, s.k)) }));
  const max = Math.max(0, ...groups.map((g, i) => series.reduce((a, s) => a + s.v[i], 0)));
  const ax = axis(max || 1, (v) => fmtCount(v));
  const labels = groups.map((g) => dayLabel(g[0].day));
  const empty = !daysLoading && !daysError && max === 0;

  // The table: the last seven days, then the period's total.
  const last7 = list.slice(-7);
  const tableCols = `minmax(180px,1.8fr) repeat(${last7.length},minmax(0,1fr)) 80px`;
  const rows = SERIES.map((s) => ({
    ...s,
    v: last7.map((d) => d[s.k]),
    total: sum(list, s.k),
  }));
  const fmt = (k: SeriesKey, v: number) => (k === "video" ? fmtVideo(v) : fmtCount(v));
  const costs = cloud && list.some((d) => d.cost != null);

  return (
    <>
      <div className="toolbar">
        {buckets && onBucket && (
          <Menu
            align="start"
            title="Bucket"
            trigger={
              <Chip k="Bucket">{buckets.find((b) => b.id === bucket)?.name ?? "All buckets"}</Chip>
            }
          >
            <MenuItem checked={!bucket} onSelect={() => onBucket(null)}>
              All buckets
            </MenuItem>
            <MenuSep />
            {buckets.map((b) => (
              <MenuItem key={b.id} icon="db" checked={bucket === b.id} onSelect={() => onBucket(b.id)}>
                {b.name}
              </MenuItem>
            ))}
          </Menu>
        )}
        <Menu
          align="start"
          title="Events"
          trigger={
            <Chip k="Events">
              <span style={{ display: "inline-flex", gap: 2 }}>
                {SERIES.filter((s) => shown.has(s.k)).map((s) => (
                  <i key={s.k} className="ws-sq" style={{ background: s.c }} />
                ))}
              </span>
              {shown.size} selected
            </Chip>
          }
        >
          {SERIES.map((s) => (
            <MenuItem
              key={s.k}
              keepOpen
              icon={<i className="ws-sq" style={{ background: s.c, margin: 3 }} />}
              checked={shown.has(s.k)}
              disabled={shown.size === 1 && shown.has(s.k)}
              onSelect={() =>
                setShown((x) => {
                  const n = new Set(x);
                  if (n.has(s.k)) n.delete(s.k);
                  else n.add(s.k);
                  return n;
                })
              }
            >
              {s.l}
            </MenuItem>
          ))}
        </Menu>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <Menu align="end" title="Period" trigger={<Chip icon="calendar">Last {period} days</Chip>}>
            {([7, 30] as const).map((p) => (
              <MenuItem key={p} checked={period === p} onSelect={() => setPeriod(p)}>
                Last {p} days
              </MenuItem>
            ))}
          </Menu>
          <Menu align="end" title="Group" trigger={<Chip>By {by}</Chip>}>
            <MenuItem checked={by === "day"} onSelect={() => setBy("day")}>
              By day
            </MenuItem>
            <MenuItem checked={by === "week"} disabled={period === 7} onSelect={() => setBy("week")}>
              By week
            </MenuItem>
          </Menu>
        </span>
      </div>
      <div className="legend" style={{ margin: "6px 0 12px" }}>
        {SERIES.filter((s) => shown.has(s.k)).map((s) => (
          <span key={s.k}>
            <i className="sw" style={{ background: s.c }} />
            {s.l}
            {s.k === "video" && <span className="f">(min)</span>}
          </span>
        ))}
      </div>
      {daysError && !daysLoading ? (
        <div className="tray nohead">
          <div className="tb">
            <div className="empty ws-err">
              <span>{daysError}</span>
              {onRetryDays && (
                <Btn v="sm" onClick={onRetryDays}>
                  Try again
                </Btn>
              )}
            </div>
          </div>
        </div>
      ) : (
        <Skeleton loading={daysLoading} id={`activity-chart-${vp === "mobile" ? "m" : "d"}`} label="Loading activity">
        <BarChart
          key={`${period}-${by}-${[...shown].join()}-${bucket ?? ""}`}
          series={series}
          ymax={ax.ymax}
          yt={ax.yt}
          x={ticks(labels, vp === "mobile" ? 3 : 5)}
          h={vp === "mobile" ? 170 : 230}
          hi={groups.length - 1}
          gap={period === 7 || by === "week" ? 14 : vp === "mobile" ? 2 : 7}
          label={`${SERIES.filter((s) => shown.has(s.k))
            .map((s) => s.l)
            .join(", ")} by ${by}`}
          titles={groups.map((g, i) => `${labels[i]}: ${SERIES.filter((s) => shown.has(s.k)).map((s) => `${s.l} ${fmt(s.k, sum(g, s.k))}`).join(", ")}`)}
          empty={empty ? "Nothing delivered in this period" : undefined}
        />
        </Skeleton>
      )}
      <div style={{ marginTop: "var(--secgap)" }}>
        {vp === "mobile" ? (
          <Table
            cols={[{ h: "Event", w: "1fr", cell: () => null }]}
            rows={daysLoading || daysError ? undefined : rows}
            loading={daysLoading}
            sample={rows}
            id="activity-days"
            label="Loading activity"
            rowKey={(r) => r.k}
            mobile={{
              icon: (r) => <i className="ws-sq" style={{ background: r.c, width: 10, height: 10 }} />,
              primary: (r) => r.l,
              sub: [() => `Last ${period} days`],
              tr: (r) => <b className="num">{fmt(r.k, r.total)}</b>,
            }}
            foot={
              costs ? (
                <div className="tf">
                  <span>Cost</span>
                  <b className="num" style={{ marginLeft: "auto", fontWeight: 600, color: "var(--ink)" }}>
                    {usd(list.reduce((a, d) => a + (d.cost ?? 0), 0))}
                  </b>
                </div>
              ) : undefined
            }
          />
        ) : (
          <Skeleton loading={daysLoading} id="activity-days" label="Loading activity">
          <div className="tray ws-daytable">
            <div className="th" style={{ gridTemplateColumns: tableCols }}>
              <span>Event</span>
              {last7.map((d) => (
                <span key={d.day} className="r">
                  {dayLabel(d.day)}
                </span>
              ))}
              <span className="r">Total</span>
            </div>
            <div className="tb">
              {rows.map((r) => (
                    <div key={r.k} className="tr" style={{ gridTemplateColumns: tableCols }}>
                      <span className="ws-cell">
                        <i className="ws-sq" style={{ background: r.c, width: 10, height: 10 }} />
                        <span className="trunc">
                          {r.l}
                          {r.k === "video" && <span className="f"> (time)</span>}
                        </span>
                      </span>
                      {r.v.map((v, i) => (
                        <span key={i} className="r num">
                          {fmt(r.k, v)}
                        </span>
                      ))}
                      <b className="r num" style={{ fontWeight: 600 }}>
                        {fmt(r.k, r.total)}
                      </b>
                    </div>
                ))}
            </div>
            {!daysLoading && costs && (
              <div className="tr" style={{ gridTemplateColumns: tableCols, border: 0, color: "var(--ink2)", minHeight: 36 }}>
                <span>Cost</span>
                {last7.map((d) => (
                  <span key={d.day} className="num" style={{ textAlign: "right" }}>
                    {d.cost != null ? usd(d.cost) : "-"}
                  </span>
                ))}
                <b className="num" style={{ textAlign: "right", fontWeight: 600, color: "var(--ink)" }}>
                  {usd(list.reduce((a, d) => a + (d.cost ?? 0), 0))}
                </b>
              </div>
            )}
          </div>
          </Skeleton>
        )}
      </div>
    </>
  );
}

function chunkFromEnd<T>(list: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let end = list.length; end > 0; end -= n) out.unshift(list.slice(Math.max(0, end - n), end));
  return out;
}

/** The last `n` UTC days, oldest first, each filled from `fill` (zeros where nothing happened). */
export function lastDays(n: number, fill: (day: number) => Omit<ActDay, "day">): ActDay[] {
  const today = Math.floor(Date.now() / DAY) * DAY;
  return Array.from({ length: n }, (_, i) => {
    const day = today - (n - 1 - i) * DAY;
    return { day, ...fill(day) };
  });
}

// ---------- logs ----------

const STATUS_FILTERS = [
  ["any", "Any status"],
  ["ok", "Success"],
  ["4xx", "Client errors (4xx)"],
  ["5xx", "Server errors (5xx)"],
] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number][0];
// What the server's search takes (activity-query.ts): anything else is dropped as typed.
const SEARCH_OUT = /[^A-Za-z0-9 ._~\-/,%@+=:()!*]/g;

function Logs({
  cloud,
  logs,
  logsLoading,
  logsError,
  onRetryLogs,
  limit,
  query,
  onOpenAsset,
  logExportHref,
  open,
  setOpen,
}: {
  cloud: boolean;
  logs: ActLog[] | undefined;
  logsLoading: boolean;
  logsError?: string | null;
  onRetryLogs?: () => void;
  limit: number;
  query?: LogQuery;
  onOpenAsset?: (l: ActLog) => void;
  logExportHref?: string;
  open: string | null;
  setOpen: (id: string | null) => void;
}) {
  const vp = useViewport();
  const narrow = vp !== "desktop";
  // Self-hosted: filters kept here, applied to the loaded requests. Cloud:
  // the query owns them and the server applies them.
  const [local, setLocal] = useState<{ bucket: string | null; status: StatusFilter; cache: CacheWord | null }>({
    bucket: null,
    status: "any",
    cache: null,
  });
  const status = query ? query.filters.status : local.status;
  const cache = query ? query.filters.cache : local.cache;
  const bucket = query ? query.filters.bucketId : local.bucket;
  const set = (change: { bucket?: string | null; status?: StatusFilter; cache?: CacheWord | null }) => {
    if (!query) return setLocal((x) => ({ ...x, ...change }));
    const { bucket: bucketId, ...rest } = change;
    query.onFilters({
      ...query.filters,
      ...(rest as Partial<LogFilters>),
      ...(bucketId !== undefined ? { bucketId } : {}),
    });
  };
  const bucketChoices = useMemo(
    () =>
      query
        ? query.buckets
        : [...new Set((logs ?? []).map((l) => l.bucket).filter((b): b is string => !!b))].sort().map((b) => ({ id: b, name: b })),
    [logs, query],
  );
  const rows = query
    ? (logs ?? [])
    : (logs ?? []).filter(
        (l) =>
          (!bucket || l.bucket === bucket) &&
          (!cache || l.cache === cache) &&
          (status === "any" ||
            (status === "ok" && l.status < 400) ||
            (status === "4xx" && l.status >= 400 && l.status < 500) ||
            (status === "5xx" && l.status >= 500)),
      );
  const shown = (logs ?? []).find((l) => l.id === open) ?? null;
  const side = !!shown && !narrow;
  const filtered = !!bucket || status !== "any" || !!cache || !!query?.filters.search;

  // The search box types freely; the query follows once typing pauses.
  const [q, setQ] = useState(query?.filters.search ?? "");
  const searchNow = query?.filters.search ?? "";
  useEffect(() => setQ(searchNow), [searchNow]);
  const queryRef = useRef(query);
  queryRef.current = query;
  useEffect(() => {
    const current = queryRef.current;
    const next = q.trim() || null;
    if (!current || next === (searchNow || null)) return;
    const timer = setTimeout(() => current.onFilters({ ...current.filters, search: next }), 350);
    return () => clearTimeout(timer);
  }, [q, searchNow]);

  const badge = (l: ActLog) => (
    <Badge dot={tone(l.status)} className="mono">
      {l.status}
    </Badge>
  );
  const cacheCell = (l: ActLog) => <span className="mono f">{l.cache && l.cache !== "NONE" ? l.cache : "-"}</span>;

  return (
    <>
      <div className="toolbar">
        {query && (
          <label className="search ws-search">
            <I n="search" />
            <input
              className="v31-bare"
              value={q}
              onChange={(e) => setQ(e.target.value.replace(SEARCH_OUT, "").slice(0, 120))}
              placeholder="Search paths"
              aria-label="Search request paths"
              spellCheck={false}
            />
            {q && (
              <button type="button" className="ws-clear" aria-label="Clear search" onClick={() => setQ("")}>
                <I n="x" s="xs" />
              </button>
            )}
          </label>
        )}
        <Menu align="start" title="Filter" trigger={<Btn icon="filter">{cache ? `Cache ${cache}` : "Filter"}</Btn>}>
          <MenuLabel>Cache</MenuLabel>
          <MenuItem checked={!cache} onSelect={() => set({ cache: null })}>
            Any
          </MenuItem>
          {(["HIT", "MISS", "ORIGINAL"] as const).map((c) => (
            <MenuItem key={c} checked={cache === c} onSelect={() => set({ cache: c })}>
              <span className="mono">{c}</span>
              <span className="f" style={{ marginLeft: 6 }}>
                {c === "HIT" ? (cloud ? "from the edge" : "from the cache") : c === "MISS" ? "transformed" : "the file as is"}
              </span>
            </MenuItem>
          ))}
        </Menu>
        <Menu
          align="start"
          title="Bucket"
          trigger={<Chip icon="db">{bucketChoices.find((b) => b.id === bucket)?.name ?? bucket ?? "All buckets"}</Chip>}
        >
          <MenuItem checked={!bucket} onSelect={() => set({ bucket: null })}>
            All buckets
          </MenuItem>
          {bucketChoices.length > 0 && <MenuSep />}
          {bucketChoices.map((b) => (
            <MenuItem key={b.id} checked={bucket === b.id} onSelect={() => set({ bucket: b.id })}>
              {b.name}
            </MenuItem>
          ))}
        </Menu>
        <Menu align="start" title="Status" trigger={<Chip icon="dot">{STATUS_FILTERS.find(([k]) => k === status)![1]}</Chip>}>
          {STATUS_FILTERS.map(([k, l]) => (
            <MenuItem key={k} checked={status === k} onSelect={() => set({ status: k })}>
              {l}
            </MenuItem>
          ))}
        </Menu>
        {filtered && (
          <Btn
            v="ghost sm"
            onClick={() => {
              if (query) {
                setQ("");
                query.onFilters({ ...query.filters, status: "any", cache: null, bucketId: null, search: null });
              } else setLocal({ bucket: null, status: "any", cache: null });
            }}
          >
            Clear
          </Btn>
        )}
        {query && (
          <span style={{ marginLeft: "auto" }}>
            <Menu
              align="end"
              title="Period"
              trigger={<Chip icon="calendar">{PERIODS.find(([k]) => k === query.filters.period)![1]}</Chip>}
            >
              {PERIODS.map(([k, l]) => (
                <MenuItem key={k} checked={query.filters.period === k} onSelect={() => query.onFilters({ ...query.filters, period: k })}>
                  {l}
                </MenuItem>
              ))}
            </Menu>
          </span>
        )}
      </div>
      <div className={cx("logwrap", side && "open")}>
        <Table
          cols={
            side
              ? [
                  { h: "Time (UTC)", w: "96px", cell: (l) => <span className="mono q">{utcTime(l.t)}</span> },
                  { h: "Status", w: "90px", cell: badge },
                  { h: "Path", w: "minmax(0,2fr)", cell: (l) => <span className="mono trunc">{l.path}</span> },
                  { h: "Cache", w: "70px", cell: cacheCell },
                ]
              : [
                  { h: "Time (UTC)", w: "96px", cell: (l) => <span className="mono q">{utcTime(l.t)}</span> },
                  { h: "Status", w: "90px", cell: badge },
                  { h: "Path", w: "minmax(0,2.4fr)", cell: (l) => <span className="mono trunc">{l.path}</span> },
                  { h: "Bucket", w: "minmax(0,1fr)", cell: (l) => <span className="q trunc">{l.bucket ?? "-"}</span> },
                  { h: "Cache", w: "70px", cell: cacheCell },
                  { h: "Size", w: "80px", r: true, cell: (l) => <span className="q num">{l.size != null ? fmtBytes(l.size) : "-"}</span> },
                ]
          }
          rows={logsLoading || logsError ? undefined : rows}
          rowKey={(l) => l.id}
          onRow={(l) => setOpen(open === l.id ? null : l.id)}
          selected={open}
          loading={logsLoading}
          sample={SAMPLE_LOGS}
          id={side ? "activity-logs-side" : "activity-logs"}
          label="Loading requests"
          error={logsError}
          onRetry={onRetryLogs}
          empty={filtered ? "No request matches these filters." : "No request yet. Deliveries show up here as they happen."}
          mobile={{
            primary: (l) => <span className="mono trunc">{l.file || l.path}</span>,
            sub: [(l) => <span className="mono">{utcTime(l.t)}</span>, (l) => l.bucket, (l) => (l.cache && l.cache !== "NONE" ? l.cache : null)],
            tr: badge,
            trs: (l) => (l.size != null ? fmtBytes(l.size) : null),
          }}
          foot={
            query ? (
              <>
                {query.hasMore && (
                  <div className="ws-more">
                    <Btn v="sm" disabled={query.loadingMore} onClick={query.onLoadMore}>
                      {query.loadingMore ? "Loading…" : "Load more"}
                    </Btn>
                  </div>
                )}
                <div className="tf">
                  <span>
                    Requests are kept for {query.retentionDays} days. Export CSV saves every request matching these filters.
                  </span>
                </div>
              </>
            ) : (
              <div className="tf">
                <span>
                  The last {limit.toLocaleString("en-US")} requests are kept. Older ones are dropped.
                </span>
                {logExportHref && (
                  <a className="tf-link" href={logExportHref}>
                    Export logs
                    <I n="right" />
                  </a>
                )}
              </div>
            )
          }
        />
        {side && shown && (
          <div className="logcol">
            <LogDetail l={shown} cloud={cloud} onClose={() => setOpen(null)} onOpenAsset={onOpenAsset} />
          </div>
        )}
      </div>
      {narrow && shown && (
        <Drawer {...(vp === "mobile" ? { cls: "lsheet" } : { dir: "right" as const, cls: "tpanel lpanel" })} onClose={() => setOpen(null)} label="Request">
          <div className="sbody logsb">
            <LogDetail l={shown} cloud={cloud} onClose={() => setOpen(null)} onOpenAsset={onOpenAsset} />
          </div>
        </Drawer>
      )}
    </>
  );
}

function LogDetail({ l, cloud, onClose, onOpenAsset }: { l: ActLog; cloud: boolean; onClose: () => void; onOpenAsset?: (l: ActLog) => void }) {
  const ok = l.status < 400;
  const copy = async (text: string, what: string) => {
    if (await copyText(text)) toast.success(`${what} copied`);
    else toast.error("Couldn't copy");
  };
  const stamp = new Date(l.t).toISOString().replace("T", " ").replace("Z", " UTC");
  const steps = l.transform ? l.transform.split(/[,/]/).filter(Boolean) : [];
  const headers: [string, string][] = [
    ...(l.size != null ? ([["content-length", String(l.size)]] as [string, string][]) : []),
    ...(l.cache && l.cache !== "NONE" ? ([["x-openinary-cache", l.cache]] as [string, string][]) : []),
    ...(l.rid ? ([["x-request-id", l.rid]] as [string, string][]) : []),
  ];
  const kv = (rows: [string, React.ReactNode][], style?: React.CSSProperties) => (
    <dl className="kv" style={style}>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: "contents" }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
  const none = <span className="f">-</span>;
  return (
    <aside className="logd" aria-label="Request">
      <div className="lcard">
        <div className="ldh">
          <Badge dot={tone(l.status)} className="mono">
            {l.status}
          </Badge>
          <b className="trunc">{l.file || l.path}</b>
          <span style={{ marginLeft: "auto", display: "flex", gap: 2 }}>
            <Btn
              v="ic ghost"
              aria-label="Copy link"
              title="Copy link to this request"
              onClick={() => void copy(`${window.location.origin}${window.location.pathname}#log=${encodeURIComponent(l.id)}`, "Link")}
            >
              <I n="link" s="s" />
            </Btn>
            <Btn v="ic ghost" aria-label="Close" onClick={onClose}>
              <I n="x" s="s" />
            </Btn>
          </span>
        </div>
        <div className="lbody">
          <div className="mono f lpath">GET {l.path}</div>
          {!ok && (
            <div className="callout ws-bad" style={{ margin: "0 14px 2px" }}>
              <I n="alert" />
              <div style={{ fontSize: 12 }}>
                <b>{statusWord(l.status)}</b>
                <div className="q">
                  {l.status === 404
                    ? `No file at this path${l.bucket ? ` in ${l.bucket}` : ""}.`
                    : l.status >= 500
                      ? "Openinary couldn't serve this request. Try the URL again; if it keeps failing, check the server logs."
                      : `The request was refused with status ${l.status}.`}
                </div>
              </div>
            </div>
          )}
          {kv([
            [
              "Status",
              <>
                <Badge dot={tone(l.status)} className="mono">
                  {l.status}
                </Badge>
                <span className="q" style={{ marginLeft: 6 }}>
                  {statusWord(l.status)}
                </span>
              </>,
            ],
            ["Asset", l.file ? <span className="trunc">{l.file}</span> : none],
            ["Bucket", l.bucket ?? none],
            ["Time", <span className="mono">{stamp}</span>],
            ["Duration", l.ms != null ? <span className="num">{ms(l.ms)}</span> : none],
            [
              "Request ID",
              l.rid ? (
                <button type="button" className="ws-copy mono" onClick={() => void copy(l.rid!, "Request ID")}>
                  {l.rid}
                  <I n="copy" s="xs" />
                </button>
              ) : (
                none
              ),
            ],
          ])}
          {steps.length > 0 && (
            <div className="lsec">
              <div className="lt">{l.kind === "video" ? "Renditions" : "Transformation"}</div>
              <div className="steps">
                {steps.map((s) => (
                  <div key={s}>
                    <span className="tag grey mono">{s}</span>
                    <span className="q">{stepText(s)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="lsec">
            <div className="lt">Delivery</div>
            {kv(
              [
                [
                  "Cache",
                  l.cache === "HIT" ? (
                    <>
                      <span className="tag green">HIT</span>
                      <span className="f" style={{ marginLeft: 6 }}>
                        {cloud ? "served from the edge" : "served from the cache"}
                      </span>
                    </>
                  ) : l.cache === "MISS" ? (
                    <>
                      <span className="tag amber">MISS</span>
                      <span className="f" style={{ marginLeft: 6 }}>
                        transformed, then stored
                      </span>
                    </>
                  ) : l.cache === "ORIGINAL" ? (
                    <>
                      <span className="tag grey">ORIGINAL</span>
                      <span className="f" style={{ marginLeft: 6 }}>
                        the file as uploaded
                      </span>
                    </>
                  ) : (
                    none
                  ),
                ],
                ["Size", l.size != null ? fmtBytes(l.size) : none],
                ...(cloud && l.billed ? ([["Billed", l.billed]] as [string, React.ReactNode][]) : []),
                ["Client", l.ua ? <span className="trunc">{l.ua}</span> : none],
                ["Referrer", l.ref ? <span className="trunc">{l.ref}</span> : none],
              ],
              { padding: 0 },
            )}
          </div>
          {headers.length > 0 && (
            <div className="lsec">
              <div className="lt">Response headers</div>
              <div className="codefile">
                <div className="fh">
                  response.headers
                  <Btn v="sm ic ghost" aria-label="Copy headers" onClick={() => void copy(headers.map(([k, v]) => `${k}: ${v}`).join("\n"), "Headers")}>
                    <I n="copy" s="xs" />
                  </Btn>
                </div>
                <pre>
                  {headers.map(([k, v], n) => (
                    <span key={k}>
                      <span className="ln">{n + 1}</span>
                      {k}: <span className="sv">{v}</span>
                      {n < headers.length - 1 ? "\n" : ""}
                    </span>
                  ))}
                </pre>
              </div>
            </div>
          )}
        </div>
        <div className="lfoot">
          {onOpenAsset && l.file && ok ? (
            <Btn icon="assets" onClick={() => onOpenAsset(l)}>
              Open asset
            </Btn>
          ) : onOpenAsset ? (
            <Btn icon="search" onClick={() => onOpenAsset(l)}>
              Search assets
            </Btn>
          ) : null}
          {l.url && (
            <Btn icon="copy" style={{ marginLeft: "auto" }} onClick={() => void copy(l.url!, "URL")}>
              Copy URL
            </Btn>
          )}
        </div>
      </div>
    </aside>
  );
}
