import { Hono } from "hono";
import { getDatabase } from "shared";

import { activityLog } from "../config/activity";
import { bucketContext, listBuckets } from "../config/buckets";
import { LOG_LIMIT } from "../utils/activity-log";
import { EVENTS_LIMIT, recentEvents } from "../utils/events";

/** What the dashboard's Usage page and Get started checklist read. */
const activity = new Hono();

// The chart's longest period is 30 days; older counts stay for later.
const COUNTS_WINDOW_MS = 30 * 24 * 3_600_000;

activity.get("/", async (c) => {
  const since = Date.now() - COUNTS_WINDOW_MS;
  const [deliveries, counts, daily, jobs] = await Promise.all([
    activityLog.deliveries(),
    activityLog.counts(since),
    activityLog.daily(since),
    (await getDatabase())
      .selectFrom("video_jobs")
      .select(["started_at", "completed_at"])
      .where("status", "=", "completed")
      .where("completed_at", ">=", since)
      .execute(),
  ]);
  // Seconds of transcoding per day, by the day each job finished.
  const video: Record<number, number> = {};
  for (const j of jobs) {
    if (!j.started_at || !j.completed_at) continue;
    const day = Math.floor(j.completed_at / 86_400_000) * 86_400_000;
    video[day] = (video[day] ?? 0) + Math.max(0, (j.completed_at - j.started_at) / 1000);
  }
  return c.json({
    deliveries,
    /** How many deliveries the log keeps, so the dashboard can say so. */
    limit: LOG_LIMIT,
    counts,
    /** Per day (UTC) and bucket: served deliveries (d) and new derivatives (x). */
    daily,
    /** Per day (UTC): seconds of video processing. */
    video: Object.entries(video).map(([day, s]) => ({ day: Number(day), s: Math.round(s) })),
  });
});

activity.get("/onboarding", async (c) =>
  c.json({
    uploaded: await activityLog.apiUploadSeen(),
    delivered: await activityLog.hasDelivered(),
  }),
);

const DAY_MS = 24 * 3_600_000;

/**
 * Whether each connected bucket still answers with its keys: one empty
 * listing per bucket, at most every few minutes, so the Home can say so.
 * Memory only: after a restart "since" starts again.
 */
const REACH_TTL_MS = 5 * 60_000;
const reach = new Map<string, { ok: boolean; at: number; since: number }>();

async function reachable(id: string): Promise<{ ok: boolean; since: number }> {
  const now = Date.now();
  const known = reach.get(id);
  if (known && now - known.at < REACH_TTL_MS) return known;
  let ok = true;
  try {
    const context = await bucketContext(id);
    await Promise.race([
      context?.storage?.list("__openinary_probe__/") ?? Promise.resolve(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 8_000)),
    ]);
  } catch {
    ok = false;
  }
  const since = ok ? 0 : known && !known.ok ? known.since : now;
  reach.set(id, { ok, at: now, since });
  return { ok, since };
}

/**
 * The Home in one read: deliveries per hour over 60 days (the chart and its
 * change against the 30 days before), new derivatives over 30 days, the files
 * delivered most, and what needs a look: failed video jobs this week and
 * buckets that no longer answer.
 */
activity.get("/home", async (c) => {
  const now = Date.now();
  const since30 = now - 30 * DAY_MS;
  const db = await getDatabase();
  const [counts, transformations, top, failed, buckets] = await Promise.all([
    activityLog.counts(now - 60 * DAY_MS),
    activityLog.transformations(since30),
    activityLog.topPaths(since30, 5),
    db
      .selectFrom("video_jobs")
      .select((eb) => [eb.fn.countAll<number>().as("n"), eb.fn.max("created_at").as("last")])
      .where("status", "=", "error")
      .where("created_at", ">=", now - 7 * DAY_MS)
      .executeTakeFirst(),
    listBuckets(),
  ]);
  const unreachable = (
    await Promise.all(
      buckets
        .filter((b) => b.source === "dashboard")
        .map(async (b) => ({ id: b.id, name: b.name, ...(await reachable(b.id)) })),
    )
  )
    .filter((b) => !b.ok)
    .map(({ id, name, since }) => ({ id, name, since }));
  return c.json({
    counts,
    transformations,
    top,
    alerts: {
      failedJobs: { count: Number(failed?.n ?? 0), last: failed?.last ? Number(failed.last) : null },
      unreachable,
    },
  });
});

/** The activity feed: recent entries only, newest first. */
activity.get("/events", async (c) => {
  const limit = Number(c.req.query("limit") ?? 20);
  return c.json({
    events: await recentEvents(Number.isFinite(limit) ? limit : 20),
    limit: EVENTS_LIMIT,
  });
});

export default activity;
