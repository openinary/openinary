import { and, eq, isNull, like, lt, or } from "drizzle-orm";
import { db } from "../shared/db/index.js";
import { user, verification } from "../shared/db/schema/auth.js";
import { videoJob } from "../shared/db/schema/video-job.js";
import { meterJob } from "../shared/video-metering.js";
import { app } from "./app.js";
import { AUTH_URL, AXIOM, DASHBOARD_ORIGIN } from "./config.js";
import { expiredUnclaimed } from "./lib/agent-account.js";
import { meterStorageDay } from "./lib/billing.js";
import { syncLifecycle } from "./lib/loops.js";
import { notify } from "./lib/push.js";
import { DAY_MS, formatReport } from "./lib/reconcile.js";
import { probeSignIn } from "./lib/sign-in-probe.js";
import { reconcileDay } from "./reconcile.js";

// Must match the daily entry in wrangler.jsonc's triggers.crons verbatim -
// `controller.cron` is the raw expression, so a typo here silently turns the
// lifecycle sync off and runs video metering twice a day instead.
const DAILY_CRON = "0 7 * * *";

/**
 * Deletes the accounts coding agents opened that nobody claimed in time
 * (lib/agent-provision.ts), and the rate-limit and claim rows that expired.
 */
async function deleteUnclaimedAgentAccounts(env: Env): Promise<void> {
  const { deleteAccountEverywhere } = await import("./lib/teardown.js");
  for (const account of await expiredUnclaimed()) {
    await deleteAccountEverywhere(env, account.id, account.email);
    await db.delete(user).where(eq(user.id, account.id));
  }
  await db
    .delete(verification)
    .where(
      and(
        or(like(verification.identifier, "agent-provision:%"), like(verification.identifier, "agent-claim%")),
        lt(verification.expiresAt, new Date()),
      ),
    );
}

/**
 * Bills every completed video job the container did not already bill when it
 * closed (see container/video-job-store.ts). Deferred to completion rather
 * than done at enqueue time so a job that errors out is never billed.
 *
 * One meterJob per row rather than a batch: autumn-js 1.2.43's batchTrack
 * throws on the 200 the API actually answers, and a per-row claim means a
 * mid-pass failure costs one row instead of the whole pass.
 */
async function meterCompletedVideoJobs(): Promise<void> {
  const rows = await db
    .select({
      id: videoJob.id,
      filePath: videoJob.filePath,
      startedAt: videoJob.startedAt,
      completedAt: videoJob.completedAt,
    })
    .from(videoJob)
    // status, not completedAt: updateJobStatus stamps completedAt for
    // "error" and "cancelled" too, and neither produced a transform.
    .where(and(eq(videoJob.status, "completed"), isNull(videoJob.meteredAt)))
    .limit(1000);
  for (const row of rows) {
    try {
      await meterJob(db, row);
    } catch (error) {
      console.error("%s", `Failed to meter video job ${row.id}`, error);
    }
  }
}

/**
 * Six-hourly canary on the one request that matters most: the exact call the
 * dashboard's Google button makes (see lib/sign-in-probe.ts).
 *
 * Dispatched into this Worker's own app in-process, not with fetch() to
 * BETTER_AUTH_URL: a Worker's subrequest to a hostname on its own zone skips
 * the Worker and goes straight to the DNS origin, which for cdn.openinary.dev
 * doesn't answer - so that fetch came back 522 on every tick while real
 * browsers, which do reach the Worker, signed in fine. Edge reachability of
 * the hostname is left to an external monitor, which sees what users see.
 *
 * Costs one verification row per attempt, expired ten minutes later and never
 * read again. Cheaper than hearing about an outage from a customer.
 */
async function checkSignIn(env: Env, ctx: ExecutionContext): Promise<void> {
  const failure = await probeSignIn(
    async (request) => app.fetch(request, env, ctx),
    { authUrl: AUTH_URL, origin: DASHBOARD_ORIGIN },
  );
  if (failure) await notify("Openinary Cloud sign-in is down", failure);
}

/**
 * Yesterday (UTC), Axiom's delivery log against Autumn's cdn_requests (see
 * lib/reconcile.ts). Runs at 07:00, so the last flushes of the day - up to a
 * minute late, longer while Autumn was down - are long in. Silent when they
 * agree; a message with the accounts that don't otherwise. Off where Axiom
 * isn't configured (local dev); configured without a query token, it throws,
 * and the cron alert says so.
 */
async function reconcileDeliveries(): Promise<void> {
  if (!AXIOM) return;
  const report = await reconcileDay(Date.now() - DAY_MS);
  console.log(
    "%s",
    `[reconcile] ${report.day}: ${report.accounts} accounts, Axiom ${report.axiomTotal}, Autumn ${report.autumnTotal}, ${report.mismatches.length} mismatches`,
  );
  if (report.mismatches.length > 0) {
    await notify("Openinary Cloud: Axiom and Autumn disagree", formatReport(report));
  }
}

/**
 * Two schedules, one handler (see wrangler.jsonc's triggers.crons). The
 * lifecycle sync scans every account and talks to Autumn and Loops once per
 * account, so it runs daily and never on the six-hourly tick - and
 * syncLifecycle's own "crossed the inactivity threshold today" test assumes
 * exactly one run per day.
 */
export function scheduled(
  controller: ScheduledController,
  env: Env,
  ctx: ExecutionContext,
): void {
  // ctx.waitUntil discards a rejection, so both jobs could fail forever in
  // silence - meterCompletedVideoJobs threw on every tick for two days once
  // the database's compute allowance ran out (Neon, August 2026), and the
  // first report was a customer who couldn't sign in. The six-hourly tick
  // queries the database unconditionally,
  // which makes it a database health check that already exists; this just
  // gives it a mouth, in the Telegram chat already watched for signups.
  //
  // ponytail: one message per failed tick, no dedup and no cooldown - a
  // real outage is 4 a day, which is noise worth having at this size. Add
  // a cooldown (last-alert timestamp in USAGE_METER) if it grates.
  const alert = (job: string) => (error: unknown) =>
    notify("Openinary Cloud cron failed", `${job}: ${error}`);

  if (controller.cron === DAILY_CRON) {
    ctx.waitUntil(syncLifecycle().catch(alert("syncLifecycle")));
    ctx.waitUntil(reconcileDeliveries().catch(alert("reconcileDeliveries")));
    ctx.waitUntil(deleteUnclaimedAgentAccounts(env).catch(alert("deleteUnclaimedAgentAccounts")));
    // One day of storage on every Pay as you go account. Daily, and only
    // here: each run bills a full day (see meterStorageDay).
    ctx.waitUntil(
      db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.suspended, false))
        .then((rows) => meterStorageDay(rows.map((row) => row.id)))
        .catch(alert("meterStorageDay")),
    );
    return;
  }
  ctx.waitUntil(
    meterCompletedVideoJobs().catch(alert("meterCompletedVideoJobs")),
  );
  ctx.waitUntil(checkSignIn(env, ctx).catch(alert("checkSignIn")));
}
