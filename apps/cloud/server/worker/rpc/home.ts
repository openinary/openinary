import { and, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { autumn } from "../../shared/autumn.js";
import { db, startsWith } from "../../shared/db/index.js";
import { videoJob } from "../../shared/db/schema/video-job.js";
import { accountRootFor } from "../../shared/tenant.js";
import type { Bindings } from "../bindings.js";
import { listBuckets } from "../lib/bucket.js";
import { EVENTS_LIMIT, recentEvents } from "../lib/events.js";
import { externalConnection } from "../lib/external-bucket.js";
import { degrade, meterFor } from "../lib/meter.js";
import { S3Bucket } from "../s3-bucket.js";
import { protectedProcedure } from "./orpc.js";

const DAY_MS = 86_400_000;

/**
 * Whether each external bucket still answers with its keys: one listing of a
 * single key, at most every few minutes per isolate. "since" is when this
 * isolate first saw it fail.
 */
const REACH_TTL_MS = 5 * 60_000;
const reach = new Map<string, { ok: boolean; at: number; since: number }>();

async function reachable(env: Bindings, bucketId: string) {
  const now = Date.now();
  const known = reach.get(bucketId);
  if (known && now - known.at < REACH_TTL_MS) return known;
  let ok = true;
  try {
    const conn = await externalConnection(env.BUCKET_OWNERS, bucketId);
    if (conn) {
      await Promise.race([
        new S3Bucket(conn).list({ prefix: conn.prefix, limit: 1 }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 8_000)),
      ]);
    }
  } catch {
    ok = false;
  }
  const entry = { ok, at: now, since: ok ? 0 : known && !known.ok ? known.since : now };
  reach.set(bucketId, entry);
  return entry;
}

/** Deliveries and image transformations per day, from Autumn's event log. */
async function dailyUsage(accountId: string, start: number) {
  const { list } = await autumn.events.aggregate({
    customerId: accountId,
    featureId: ["cdn_requests", "image_transformations"],
    customRange: { start, end: Date.now() },
    binSize: "day",
  });
  return list.map((bin) => ({
    day: bin.period,
    deliveries: bin.values.cdn_requests ?? 0,
    transformations: bin.values.image_transformations ?? 0,
  }));
}

export const homeRouter = {
  /**
   * The Home in one read: deliveries and transformations per day over 60
   * days (the chart, and its change against the 30 days before), the files
   * delivered most in 30 days, and what needs a look: failed video jobs this
   * week, external buckets that no longer answer. Each part degrades on its
   * own, so one slow upstream leaves the rest of the page standing.
   */
  summary: protectedProcedure.handler(async ({ context }) => {
    const { accountId } = context.account;
    const now = Date.now();
    const [days, top, failed, buckets] = await Promise.all([
      degrade(dailyUsage(accountId, now - 60 * DAY_MS), null, "read home usage"),
      degrade(meterFor(context.env.USAGE_METER, accountId).topPaths(now - 30 * DAY_MS, 5), null, "read top paths"),
      db
        .select({ n: sql<number>`count(*)`, last: sql<number | null>`max(${videoJob.createdAt})` })
        .from(videoJob)
        .where(
          and(
            startsWith(videoJob.filePath, `${accountRootFor(accountId)}/`),
            eq(videoJob.status, "error"),
            gte(videoJob.createdAt, now - 7 * DAY_MS),
          ),
        ),
      listBuckets(accountId),
    ]);
    const unreachable = (
      await Promise.all(
        buckets
          .filter((b) => b.storage === "external")
          .map(async (b) => ({ id: b.id, name: b.name, ...(await reachable(context.env, b.id)) })),
      )
    )
      .filter((b) => !b.ok)
      .map(({ id, name, since }) => ({ id, name, since }));
    return {
      days,
      top: top?.map((t) => ({ bucket: t.b, path: t.p, n: t.n })) ?? null,
      alerts: {
        failedJobs: { count: Number(failed[0]?.n ?? 0), last: failed[0]?.last ? Number(failed[0].last) : null },
        unreachable,
      },
    };
  }),

  /** The activity feed: recent entries only, newest first. */
  events: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(EVENTS_LIMIT).default(20) }).optional())
    .handler(async ({ context, input }) => ({
      events: await recentEvents(context.account.accountId, input?.limit ?? 20),
      limit: EVENTS_LIMIT,
    })),
};
