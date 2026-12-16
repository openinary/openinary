"use client";

/**
 * Home, the prototype's layout C: four stat tiles, what needs a look (or the
 * Get started checklist on a new account), then a two-column grid of cards:
 * deliveries, most delivered (guides on a new account), recent uploads and
 * the activity feed. Each product's page hands over what only it can read
 * (summary, feed, plan); storage and recent uploads are read here, through
 * the same /storage routes on both.
 */
import { assertOk, getMediaType, useOpeninary, useStorageStats } from "@openinary/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useSyncExternalStore, useState } from "react";
import { Skeleton } from "skullet/react";

import { useDashboard } from "../../adapter";
import { useDocumentTitle } from "../../hooks/use-document-title";
import { UploadModal, useUploads } from "../assets/upload";
import { ROUTES } from "../nav";
import { docs, PageHead, Thumb } from "../playgrounds/common";
import { FWLOGO } from "../playgrounds/integrate";
import { Avatar, Btn, cx, FileName, I, Meter, Sec, Sk } from "../primitives";
import { AgentLogo, copyWithToast } from "../settings/mcp/agents";
import { useViewport } from "../viewport";
import { DayChart } from "./chart";
import {
  actorLabel,
  ago,
  change,
  daySeries,
  eventText,
  fmtCount,
  fmtShort,
  type HomeEvent,
  type HomeSummary,
  type Query,
  shortDate,
  sizeParts,
} from "./data";

export type HomeAlert = {
  key: string;
  tone: "red" | "amber";
  icon: string;
  text: string;
  /** "12 min ago", "Since 2 Dec". */
  when?: string;
  /** `pri` for the one way out of something blocking (Cloud: files not loading). */
  action: { label: string; href: string; pri?: boolean };
};

type Recent = {
  files: { name: string; path: string; size: number; mtime: string }[];
  week: number;
  /** Count and bytes of every file; past the listing's cap (truncated) only of those read. */
  total: number;
  size: number;
  truncated?: boolean;
};

// Get started folds to its title (Hide) and opens again (Show); the choice is kept on this device.
const HIDE_KEY = "openinary:home-setup-hidden";
const hideListeners = new Set<() => void>();
function useSetupCollapsed() {
  const collapsed = useSyncExternalStore(
    (cb) => {
      hideListeners.add(cb);
      return () => hideListeners.delete(cb);
    },
    () => localStorage.getItem(HIDE_KEY) === "1",
    () => false,
  );
  const toggle = () => {
    if (collapsed) localStorage.removeItem(HIDE_KEY);
    else localStorage.setItem(HIDE_KEY, "1");
    for (const cb of hideListeners) cb();
  };
  return [collapsed, toggle] as const;
}

// What the conditional sections looked like last visit, so their space is held while the data loads.
const SHAPE_KEY = "openinary:home-shape";
type Shape = { setup: boolean; alerts: number };
function useLastShape(): Shape {
  const raw = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(SHAPE_KEY),
    () => null,
  );
  return useMemo(() => {
    try {
      return { setup: true, alerts: 0, ...(raw ? JSON.parse(raw) : {}) };
    } catch {
      return { setup: true, alerts: 0 };
    }
  }, [raw]);
}

/** The five newest files of the bucket, how many arrived this week, and the count. */
function useRecent() {
  const { apiBaseUrl, transformBaseUrl, fetch } = useOpeninary();
  return useQuery({
    // Under @openinary/ui's storageKeys.all, so an upload or delete anywhere refreshes it.
    queryKey: ["openinary", "storage-tree", "recent", apiBaseUrl, transformBaseUrl],
    queryFn: async (): Promise<Recent> => {
      const res = await fetch(`${apiBaseUrl}/storage/recent?limit=5`);
      assertOk(res);
      return res.json();
    },
  });
}

const TONES = {
  red: { background: "var(--red-bg)", borderColor: "var(--red-line)", color: "var(--red)" },
  amber: { background: "var(--amber-bg)", borderColor: "var(--amber-line)", color: "var(--amber-ink)" },
};

function Retry({ what, onRetry }: { what: string; onRetry: () => unknown }) {
  return (
    <div className="empty hm-err">
      Couldn’t load {what}.{" "}
      <button type="button" className="hm-link" onClick={() => onRetry()}>
        Try again
      </button>
    </div>
  );
}

/**
 * A tray of rows; each row's cells sit on the prototype's flex line. With
 * an `id`, the rows sit in a skeleton (inside .tb, so the tray still fills
 * its column) while `loading`.
 */
function Rows({
  cols,
  children,
  fill = true,
  id,
  loading = false,
  label,
}: {
  cols: string;
  children: React.ReactNode;
  fill?: boolean;
  id?: string;
  loading?: boolean;
  label?: string;
}) {
  return (
    <div className={cx("tray nohead hm-rows", fill && "hfill")} style={{ ["--cols" as string]: cols }}>
      <div className="tb">
        {id ? (
          <Skeleton loading={loading} id={id} label={label}>
            {children}
          </Skeleton>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/* Sample data, drawn under the skeletons while the real data loads. Never shown. */
const SAMPLE_T = Date.parse("2026-11-12T10:00:00Z");
const SAMPLE_NAMES = ["hero-banner-2026.jpg", "product-shot.png", "team-offsite-recap.mp4", "landing-header-wide.webp", "photo-0142.jpg"];
const SAMPLE_TOP = SAMPLE_NAMES.map((name, i) => ({ bucket: "", path: `sample/${name}`, n: 1800 - i * 260 }));
const SAMPLE_RECENT = SAMPLE_NAMES.map((name) => ({ name, path: `sample/${name}`, size: 1_240_000, mtime: "2026-11-12T10:00:00Z" }));
const SAMPLE_EVENTS: HomeEvent[] = SAMPLE_NAMES.map((name, i) => ({
  id: `sample-${i}`,
  t: SAMPLE_T,
  actor: { id: null, name: "Sample person", kind: "user" },
  action: "upload",
  target: `sample/${name}`,
  count: 1,
  bucket: "",
}));
/** A sample file's icon, the size of the Thumb it stands for. */
const sampleIcon = (
  <span className="ficon" style={{ width: 24, height: 24, borderRadius: 5 }}>
    <I n="image" s="xs" />
  </span>
);

export function HomePage({
  summary,
  events,
  bucket,
  storagePlan,
  alerts: extraAlerts = [],
  refused,
  hasBucket,
  canManageBuckets,
}: {
  summary: Query<HomeSummary>;
  events: Query<HomeEvent[]>;
  /** The bucket browsed now ("" for the default): Most delivered links and previews only its files. */
  bucket: string;
  /** Cloud on a plan with a storage allowance: the account's bytes stored and allowed. */
  storagePlan?: { used: number; cap: number } | null;
  /** What else needs a look (Cloud: a plan limit near, a failed payment). */
  alerts?: HomeAlert[];
  /** Cloud: requests refused at a plan limit per day, drawn in red on the deliveries chart. */
  refused?: { t: number; n: number }[] | null;
  /** Self-hosted: whether a bucket is set up (undefined while loading). */
  hasBucket?: boolean;
  /** Self-hosted: whether this person may connect buckets (admins). */
  canManageBuckets?: boolean;
}) {
  useDocumentTitle("Home");
  const ad = useDashboard();
  const { Link } = ad;
  const cloud = ad.storageNoun === "bucket";
  const { readOnly, apiBaseUrl: apiBase } = useOpeninary();
  const mobile = useViewport() === "mobile";
  const workspace = ad.useWorkspaceName();
  const stats = useStorageStats();
  const recent = useRecent();
  const hasKey = ad.useHasApiKey();
  const canKeys = ad.useCanManageApiKeys();
  const { hasUploaded, hasDelivered } = ad.useOnboardingSignals();
  const agents = ad.useConnectedAgents?.().agents;
  const aiPrompt = ad.useAiPrompt();
  const [collapsed, toggleSetup] = useSetupCollapsed();
  // Animate only a fold the user asked for, not the stored state applied on load.
  const [foldAnim, setFoldAnim] = useState(false);
  const last = useLastShape();
  const uploads = useUploads();
  const [uploadOpen, setUploadOpen] = useState(false);
  const router = ad.useRouter();
  const qc = useQueryClient();

  const s = summary.data;
  const series = s?.deliveries ? daySeries(s.deliveries) : null;
  const refusedDays = refused?.length ? daySeries(refused) : null;
  // The chart drawn under the skeleton: the real days, sample counts.
  const sampleSeries = useMemo(() => {
    const d = daySeries([]);
    const values = d.values.map((_, i) => 40 + ((i * 37) % 60));
    return { ...d, values, total: values.reduce((a, b) => a + b, 0), prev: 2000 };
  }, []);
  // A complete listing is exact; the stored stats can lag behind it, and take over past its cap.
  const exact = recent.data && !recent.data.truncated ? recent.data : null;
  const totals = exact
    ? { fileCount: exact.total, size: exact.size }
    : recent.data || recent.isError
      ? stats.data?.storage
      : undefined;
  const totalsErr = !totals && stats.isError && (recent.isError || !!recent.data);
  const totalsQ = {
    refetch: () => {
      stats.refetch();
      recent.refetch();
    },
  };
  const fileCount = totals?.fileCount;
  const uploaded = (fileCount ?? 0) > 0 || !!hasUploaded;

  // Get started: what each product asks of a new account.
  const upload = () => setUploadOpen(true);
  // A step this person's role can't act on (`can: false`) is left out, rather than shown with a button that fails.
  const allSteps: { title: string; done: boolean | undefined; can?: boolean; act: (pri: boolean) => React.ReactNode }[] = cloud
    ? [
        { title: "Create the workspace", done: true, act: () => null },
        {
          title: "Upload a first file",
          done: fileCount === undefined ? undefined : uploaded,
          can: !readOnly,
          act: (pri) => (
            <Btn v={cx("sm", pri && "pri")} icon="upload" onClick={upload} disabled={readOnly}>
              Upload
            </Btn>
          ),
        },
        {
          title: "Connect an agent",
          done: agents === undefined ? undefined : agents.length > 0,
          act: (pri) => (
            <Btn
              v={cx("sm", pri && "pri")}
              icon="copy"
              onClick={() => ad.agentSetupPrompt && copyWithToast(ad.agentSetupPrompt, "Prompt copied")}
            >
              Copy prompt
            </Btn>
          ),
        },
        {
          title: "Add Openinary to your app",
          done: hasKey === undefined || hasDelivered === undefined ? undefined : hasKey || hasDelivered,
          act: (pri) => (
            <Link href={ROUTES.integrate} className={cx("btn sm", pri && "pri")}>
              Guides
            </Link>
          ),
        },
      ]
    : [
        { title: "Create the admin account", done: true, act: () => null },
        {
          title: "Connect your S3 bucket",
          done: hasBucket,
          can: canManageBuckets !== false,
          act: (pri) => (
            <Link href="/settings/buckets" className={cx("btn sm", pri && "pri")}>
              <I n="plus" />
              Connect bucket
            </Link>
          ),
        },
        {
          title: "Upload a first file",
          done: fileCount === undefined ? undefined : uploaded,
          can: !readOnly,
          act: (pri) => (
            <Btn v={cx("sm", pri && "pri")} icon="upload" onClick={upload} disabled={readOnly}>
              Upload
            </Btn>
          ),
        },
        {
          // Done once the app really works: a key exists, the app uploaded with it, and a file reached the public.
          title: "Add Openinary to your app",
          done:
            hasKey === undefined || hasUploaded === undefined || hasDelivered === undefined
              ? undefined
              : hasKey && hasUploaded && hasDelivered,
          // The button asks for what is still missing: a key first (for whoever may make one), then the app itself.
          act: (pri) =>
            !hasKey && canKeys ? (
              <Link href="/settings/api-keys" className={cx("btn sm", pri && "pri")}>
                <I n="plus" />
                Create API key
              </Link>
            ) : (
              <Btn
                v={cx("sm", pri && "pri")}
                icon="copy"
                disabled={!aiPrompt}
                onClick={() => aiPrompt && copyWithToast(aiPrompt, "Prompt copied")}
              >
                Copy agent prompt
              </Btn>
            ),
        },
      ];
  const steps = allSteps.filter((st) => st.can !== false);
  const known = steps.every((st) => st.done !== undefined);
  const doneN = steps.filter((st) => st.done).length;
  const showSetup = known && doneN < steps.length;
  // Until every step is known, hold the section's space if it showed last visit.
  const setupShown = known ? showSetup : last.setup;
  const next = steps.findIndex((st) => !st.done);
  // One primary per screen: while Get started is open its next step holds it, so Upload steps back.
  const uploadPri = !setupShown || collapsed;
  // A new account: nothing stored, nothing delivered yet.
  const fresh = fileCount === 0 && (series ? series.total === 0 && !series.prev : true);

  const alerts: HomeAlert[] = s
    ? [
        ...(s.failedJobs.count
          ? [
              {
                key: "jobs",
                tone: "red" as const,
                icon: "film",
                text: `${s.failedJobs.count} video job${s.failedJobs.count > 1 ? "s" : ""} failed`,
                when: s.failedJobs.last ? ago(s.failedJobs.last) : undefined,
                action: { label: "Open", href: "/settings/activity" },
              },
            ]
          : []),
        ...s.unreachable.map((b) => ({
          key: `b-${b.id}`,
          tone: "amber" as const,
          icon: "key",
          text: mobile ? `${b.name} can’t be reached` : `${b.name} can’t be reached with its keys`,
          when: `Since ${shortDate(b.since)}`,
          action: { label: "Check keys", href: "/settings/buckets" },
        })),
        ...extraAlerts,
      ]
    : extraAlerts;

  const alertsKnown = !!s || summary.isError;
  useEffect(() => {
    if (!known || !alertsKnown) return;
    localStorage.setItem(SHAPE_KEY, JSON.stringify({ setup: showSetup, alerts: alerts.length }));
  }, [known, alertsKnown, showSetup, alerts.length]);
  // Last visit's alerts, drawn under a skeleton until this visit's arrive.
  const shownAlerts: HomeAlert[] = alertsKnown
    ? alerts
    : Array.from({ length: Math.min(last.alerts, 5) }, (_, i) => ({
        key: `sample-${i}`,
        tone: "amber" as const,
        icon: "key",
        text: "sample-bucket can’t be reached with its keys",
        when: "Since 1 Dec",
        action: { label: "Check keys", href: "/settings/buckets" },
      }));

  // Stat tiles.
  const dim = fresh ? { color: "var(--ink3)" } : undefined;
  const statErr = (q: { refetch: () => unknown }) => (
    <>
      <div className="v hm-na">Unavailable</div>
      <div className="s">
        <button type="button" className="hm-link" onClick={() => q.refetch()}>
          Try again
        </button>
      </div>
    </>
  );
  // A tile still loading: the loaded markup with sample values, under the row's skeleton.
  const skStat = (
    <>
      <div className="v">1,284</div>
      <div className="s">Last 30 days</div>
    </>
  );
  const statsLoading = (!totals && !totalsErr) || (!s && !summary.isError);
  // On a capped plan the tile shows the account against its allowance, else this bucket.
  const storageCap = storagePlan?.cap;
  const size = storagePlan ? storagePlan.used : (totals?.size ?? 0);
  const [sv, su] = sizeParts(size);
  const capPct = storageCap ? Math.min(100, (size / storageCap) * 100) : 0;

  const tiles = (
    <Skeleton loading={statsLoading} id="home-stats" label="Loading stats">
    <div className="card stats">
      <div className="stat">
        <div className="k">Assets</div>
        {totalsErr ? (
          statErr(totalsQ)
        ) : totals ? (
          <>
            <div className="v" style={dim}>
              {(fileCount ?? 0).toLocaleString("en-US")}
            </div>
            {!fileCount ? (
              <div className="s">No uploads yet</div>
            ) : recent.data?.week ? (
              <div className="s" style={{ color: "var(--green-ink)" }}>
                +{recent.data.week.toLocaleString("en-US")} this week
              </div>
            ) : (
              <div className="s">{recent.data ? "None new this week" : <Sk w={80} />}</div>
            )}
          </>
        ) : (
          skStat
        )}
      </div>
      <div className="stat">
        <div className="k">
          Storage
          {storageCap && totals ? <span className="f num">{Math.round(capPct)}%</span> : null}
        </div>
        {totalsErr ? (
          statErr(totalsQ)
        ) : totals ? (
          <>
            <div className="v" style={size ? undefined : { color: "var(--ink3)" }}>
              {sv} <small>{storageCap ? `${su} of ${sizeParts(storageCap).join(" ")}` : su}</small>
            </div>
            {storageCap ? (
              <div className="s smeter">
                <Meter p={capPct} />
              </div>
            ) : !cloud && hasBucket === false ? (
              <div className="s">On this server's disk</div>
            ) : (
              <div className="s trunc">{workspace ? `In ${workspace}` : <Sk w={80} />}</div>
            )}
          </>
        ) : (
          skStat
        )}
      </div>
      <div className="stat">
        <div className="k">Deliveries</div>
        {summary.isError || (s && !series) ? (
          statErr(summary)
        ) : series ? (
          <>
            <div className="v" style={series.total ? undefined : { color: "var(--ink3)" }}>
              {fmtCount(series.total)}
            </div>
            <div className="s">Last 30 days</div>
          </>
        ) : (
          skStat
        )}
      </div>
      <div className="stat">
        <div className="k">Transformations</div>
        {summary.isError || (s && s.transformations30 === null) ? (
          statErr(summary)
        ) : s ? (
          <>
            <div className="v" style={s.transformations30 ? undefined : { color: "var(--ink3)" }}>
              {fmtCount(s.transformations30 ?? 0)}
            </div>
            <div className="s">Last 30 days</div>
          </>
        ) : (
          skStat
        )}
      </div>
    </div>
    </Skeleton>
  );

  // Deliveries card.
  const pct = series ? change(series.total, series.prev) : null;
  const deliveries = (
    <div className="tray nohead hfill">
      <div className="tb" style={{ padding: "14px 16px 12px" }}>
        {summary.isError || (s && !series) ? (
          <Retry what="deliveries" onRetry={summary.refetch} />
        ) : (
          <Skeleton loading={!series} id="home-deliveries" label="Loading deliveries">
            {(() => {
              const sr = series ?? sampleSeries;
              return (
                <>
                  <div className="hm-total">
                    <span className="num" style={sr.total ? undefined : { color: "var(--ink3)" }}>
                      {fmtCount(sr.total)}
                    </span>
                    {pct && (
                      <span className="num" style={{ color: pct.startsWith("-") ? "var(--red)" : "var(--green-ink)" }}>
                        {pct}
                      </span>
                    )}
                  </div>
                  <DayChart
                    starts={sr.starts}
                    values={sr.values}
                    refused={refusedDays?.values}
                    empty={sr.total || refusedDays?.total ? undefined : "Shows up after the first delivery"}
                  />
                  {!!refusedDays?.total && (
                    <div className="legend hm-legend">
                      <span>
                        <i className="sw" style={{ background: "var(--bar)" }} />
                        Delivered
                      </span>
                      <span>
                        <i className="sw hm-refused" />
                        Refused at the limit <span className="f num">{fmtCount(refusedDays.total)}</span>
                      </span>
                    </div>
                  )}
                </>
              );
            })()}
          </Skeleton>
        )}
      </div>
    </div>
  );

  // Most delivered.
  const topCols = "minmax(0,1fr) 90px 52px";
  const top = summary.isError ? (
    <Rows cols={topCols}>
      <Retry what="the most delivered files" onRetry={summary.refetch} />
    </Rows>
  ) : s && !s.top?.length ? (
    <Rows cols={topCols}>
      <div className="empty">
        {s.top ? "Your most delivered files show up here." : "Counts aren’t available right now."}
      </div>
    </Rows>
  ) : (
    <Rows cols={topCols} id="home-top" loading={!s} label="Loading the most delivered files">
      {(s?.top ?? SAMPLE_TOP).map((t, _, all) => {
        const here = !!s && t.bucket === bucket;
        const type = getMediaType(t.path);
        const name = t.path.slice(t.path.lastIndexOf("/") + 1);
        const cells = (
          <>
            <span>
              {!s ? (
                sampleIcon
              ) : here && type ? (
                <Thumb file={{ id: t.path, name, path: t.path, type }} size={24} />
              ) : (
                <span className="ficon">
                  <I n={type === "video" ? "film" : type === "image" ? "image" : "file"} s="xs" />
                </span>
              )}
              <span className="trunc" title={t.path}>
                {name}
              </span>
            </span>
            <span>
              <span style={{ flex: 1 }}>
                <Meter p={Math.round((t.n / all[0].n) * 100)} color="var(--acc)" />
              </span>
            </span>
            <span className="r">
              <span className="q num">{t.n >= 1000 && t.n < 1e6 ? `${(t.n / 1000).toFixed(1)}K` : fmtShort(t.n)}</span>
            </span>
          </>
        );
        return here ? (
          <Link key={`${t.bucket}\n${t.path}`} href={`${ROUTES.assets}?asset=${encodeURIComponent(t.path)}`} className="tr click">
            {cells}
          </Link>
        ) : (
          <div key={`${t.bucket}\n${t.path}`} className="tr">
            {cells}
          </div>
        );
      })}
    </Rows>
  );

  // Recent uploads.
  const upCols = "minmax(0,1fr) auto";
  const drop = (
    <div
      className="hm-drop"
      onDragOver={(e) => {
        if (!readOnly) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (readOnly || !e.dataTransfer.files.length) return;
        uploads.add([...e.dataTransfer.files], "");
        setUploadOpen(true);
      }}
    >
      <span className="f">
        <I n="upload" s="l" />
      </span>
      <div style={{ marginTop: 8 }}>{readOnly ? "No files yet" : "Drop files here"}</div>
      {!readOnly && (
        <div style={{ marginTop: 12 }}>
          <Btn v="sm" icon="upload" onClick={upload}>
            Upload
          </Btn>
        </div>
      )}
    </div>
  );
  const recentCard = recent.isError ? (
    <Rows cols={upCols}>
      <Retry what="recent uploads" onRetry={recent.refetch} />
    </Rows>
  ) : recent.data && !recent.data.files.length ? (
    <div className="tray nohead hfill">
      <div className="tb" style={{ display: "flex", flexDirection: "column" }}>
        {drop}
      </div>
    </div>
  ) : (
    <Rows cols={upCols} id="home-recent" loading={!recent.data} label="Loading recent uploads">
      {(recent.data?.files ?? SAMPLE_RECENT).map((f) => {
        const type = getMediaType(f.name);
        return (
          <Link key={f.path} href={`${ROUTES.assets}?asset=${encodeURIComponent(f.path)}`} className="tr click">
            <span>
              {!recent.data ? (
                sampleIcon
              ) : type ? (
                <Thumb file={{ id: f.path, name: f.name, path: f.path, type }} size={24} />
              ) : (
                <span className="ficon">
                  <I n="file" s="xs" />
                </span>
              )}
              <FileName name={f.name} title={f.path} />
            </span>
            <span className="r">
              <span className="q num">{ago(Date.parse(f.mtime))}</span>
            </span>
          </Link>
        );
      })}
    </Rows>
  );

  // Activity.
  const feedCols = "24px minmax(0,1fr) auto";
  const feed = events.isError ? (
    <Rows cols={feedCols}>
      <Retry what="activity" onRetry={events.refetch} />
    </Rows>
  ) : events.data && !events.data.length ? (
    <Rows cols={feedCols}>
      <div className="empty">Uploads, folders, keys and new members show up here.</div>
    </Rows>
  ) : (
    <Rows cols={feedCols} id="home-feed" loading={!events.data} label="Loading activity">
      {(events.data ?? SAMPLE_EVENTS).slice(0, 5).map((e) => {
        const line = `${actorLabel(e.actor)} ${eventText(e, workspace ?? "the workspace")}`;
        return (
          <div key={e.id} className="tr">
            <span>
              {e.actor.kind === "user" ? (
                <Avatar name={e.actor.name} size={22} />
              ) : e.actor.kind === "agent" ? (
                <AgentLogo name={e.actor.name} size={22} />
              ) : (
                <span className="ficon" style={{ width: 22, height: 22 }}>
                  <I n={e.actor.kind === "key" ? "key" : "code"} s="xs" />
                </span>
              )}
            </span>
            <span>
              <span className="trunc" title={line}>
                {line}
              </span>
            </span>
            <span className="r">
              <span className="f num hm-when">{ago(e.t)}</span>
            </span>
          </div>
        );
      })}
    </Rows>
  );

  const guides = (
    <Rows cols="20px minmax(0,1fr) auto" fill={false}>
      {(
        [
          ["next", "Next.js", docs("guides/integrate/nextjs")],
          ["react", "React", docs("guides/integrate/react")],
          ["http", "HTTP API", docs(cloud ? "cloud/api" : "media-transformations/overview")],
        ] as const
      ).map(([k, t, href]) => (
        <a key={k} href={href} target="_blank" rel="noreferrer" className="tr click">
          <span>{FWLOGO[k](18)}</span>
          <span>{t}</span>
          <span className="r f">
            <I n="ext" s="s" />
          </span>
        </a>
      ))}
    </Rows>
  );

  const setup = (
    <div className={cx("gs", collapsed && "on")}>
      <Sec
        title="Get started"
        meta={`${doneN} of ${steps.length}`}
        acts={
          // Not drawn in the skeleton (hover only while open, always shown once folded: see .gshide in v31.css).
          <button
            type="button"
            className="btn ghost sm gshide"
            skullet-ignore=""
            aria-expanded={!collapsed}
            onClick={() => {
              setFoldAnim(true);
              toggleSetup();
            }}
          >
            {/* Its own element: skullet fades it in on reveal, also under a hovering pointer. */}
            <span>{collapsed ? "Show" : "Hide"}</span>
          </button>
        }
      />
      <div className={cx("v31-fold", foldAnim && "v31-anim")} data-open={!collapsed} inert={collapsed || undefined}>
        <div>
          <Rows cols={mobile ? "32px minmax(0,1fr) auto" : "28px minmax(0,1fr) auto auto"} fill={false}>
            {steps.map((st, i) => (
              <div key={st.title} className="tr">
                <span>
                  {st.done ? (
                    <span className="ficon hm-done">
                      <I n="check" s="s" />
                    </span>
                  ) : (
                    <span className="ficon num" style={{ fontSize: 11.5, color: "var(--ink2)" }}>
                      {i + 1}
                    </span>
                  )}
                </span>
                <span>
                  <span className={cx("trunc", st.done && "f")} style={st.done ? { textDecoration: "line-through" } : undefined}>
                    {st.title}
                  </span>
                </span>
                {!mobile && <span />}
                <span className="r">{st.done ? null : st.act(i === next)}</span>
              </div>
            ))}
          </Rows>
        </div>
      </div>
    </div>
  );

  // Its own wrapper carries the section gap: inside <Skeleton> the title is a
  // first child, and .sec:first-child drops its margin (same as .gs above).
  const needsLook = shownAlerts.length > 0 && (
    <div className="hm-sec">
      <Skeleton loading={!alertsKnown} id="home-alerts" label="Loading alerts">
        <Sec title="Needs a look" meta={shownAlerts.length} />
        <Rows cols={mobile ? "28px minmax(0,1fr) auto" : "28px minmax(0,1fr) auto auto"} fill={false}>
          {shownAlerts.map((a) => (
            <div key={a.key} className="tr">
              <span>
                <span className="ficon" style={TONES[a.tone]}>
                  <I n={a.icon} s="s" />
                </span>
              </span>
              {mobile ? (
                <span>
                  <span className="two">
                    <span className="trunc">{a.text}</span>
                    {a.when && <span className="f">{a.when}</span>}
                  </span>
                </span>
              ) : (
                <>
                  <span>
                    <span className="trunc" title={a.text}>
                      {a.text}
                    </span>
                  </span>
                  <span>
                    <span className="f num" style={{ fontSize: 12 }}>
                      {a.when}
                    </span>
                  </span>
                </>
              )}
              <span className="r">
                <Link href={a.action.href} className={cx("btn sm", a.action.pri && "pri")}>
                  {a.action.label}
                </Link>
              </span>
            </div>
          ))}
        </Rows>
      </Skeleton>
    </div>
  );

  return (
    <div className="page hm">
      <PageHead icon="home" title="Home">
        {!readOnly && (
          <Btn v={uploadPri ? "pri" : undefined} icon="upload" onClick={upload}>
            Upload
          </Btn>
        )}
      </PageHead>
      {tiles}
      {setupShown && (
        <Skeleton loading={!known} id="home-setup" label="Loading setup">
          {setup}
        </Skeleton>
      )}
      {needsLook}
      <div className="hgrid">
        <div className="hcol">
          <Sec title="Deliveries" meta="30 days" />
          {deliveries}
        </div>
        {fresh ? (
          <>
            <div className="hcol">
              <Sec title="Recent uploads" />
              {recentCard}
            </div>
            <div className="hcol">
              <Sec title="Activity" />
              {feed}
            </div>
            <div className="hcol">
              <Sec title="Guides" />
              {guides}
            </div>
          </>
        ) : (
          <>
            <div className="hcol">
              <Sec title="Most delivered" meta="30 days" />
              {top}
            </div>
            <div className="hcol">
              <Sec
                title="Recent uploads"
                acts={
                  <Link href={ROUTES.assets} className="btn ghost sm">
                    All assets
                  </Link>
                }
              />
              {recentCard}
            </div>
            <div className="hcol">
              <Sec
                title="Activity"
                acts={
                  <Link href="/settings/activity" className="btn ghost sm">
                    Logs
                  </Link>
                }
              />
              {feed}
            </div>
          </>
        )}
      </div>
      <UploadModal
        open={uploadOpen}
        onOpenChange={(open) => {
          setUploadOpen(open);
          // The tiles' count and size (useStorageStats's key), not under storage-tree.
          if (!open) qc.invalidateQueries({ queryKey: ["openinary", "storage-stats", apiBase] });
        }}
        folder=""
        uploads={uploads}
        onView={(folder) => router.push(folder ? `${ROUTES.assets}?folder=${encodeURIComponent(folder)}` : ROUTES.assets)}
      />
    </div>
  );
}
