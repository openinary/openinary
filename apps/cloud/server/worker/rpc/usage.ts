import { z } from "zod";
import { DASHBOARD_ORIGIN, dashboardUrl, planSettingsUrl } from "../config.js";
import { captureEvent } from "../lib/analytics.js";
import {
  getPaymentMethod,
  getUsage,
  getUsageHistory,
  openBillingPortal,
  startUpgradeCheckout,
} from "../lib/billing.js";
import {
  apiUploadSeen,
  meterFor,
  pendingCdnRequests,
  readDeliveries,
  readOnboarded,
  withPendingCdn,
} from "../lib/meter.js";
import { MAX_EVENTS } from "../lib/delivery-log.js";
import { readActivityPage } from "../activity.js";
import { ACTIVITY_RETENTION_DAYS, activityFilters, decodeCursor, PAGE_SIZE } from "../lib/activity-query.js";
import { recentVideoJobs } from "../video-jobs.js";
import { withoutUnclaimedHold } from "../lib/agent-account.js";
import { accountProcedure, protectedProcedure } from "./orpc.js";

/** Option ids from the onboarding form, never free text. */
const slug = z.string().regex(/^[a-z0-9-]{1,40}$/);

/**
 * Accounts that existed before the questionnaire shipped never see it: they
 * set themselves up long ago, and a form between them and their library would
 * be a toll, not an onboarding.
 */
const ONBOARDING_SHIPPED_AT = Date.parse("2026-10-01T00:00:00Z");

export const usageRouter = {
  get: protectedProcedure.handler(async ({ context }) => {
    const userId = context.account.accountId;
    const [summary, pendingCdn] = await Promise.all([
      getUsage(userId, context.account.customerData),
      pendingCdnRequests(context.env, userId),
    ]);
    return withPendingCdn(
      withoutUnclaimedHold(summary, context.account.customerData.email),
      pendingCdn,
    );
  }),

  /**
   * Daily usage since the start of the current period, for the spend curve.
   * The client sends the start it already derives from usage.get, rather than
   * this costing a second customer lookup; it is clamped to the last 35 days,
   * which is all a monthly period can span.
   */
  history: protectedProcedure
    .input(z.object({ start: z.number().int() }))
    .handler(async ({ context, input }) => {
      const earliest = Date.now() - 35 * 24 * 60 * 60 * 1000;
      try {
        return await getUsageHistory(
          context.account.accountId,
          Math.max(input.start, earliest),
        );
      } catch (error) {
        // The curve is a nicety: without it the page still has every figure.
        console.error("Failed to read usage history", error);
        return [];
      }
    }),

  /**
   * Requests refused at a quota (402) per day over the last 30 days, and when
   * the current run of refusals began: the "files not loading" bar and the
   * Home chart's red bars. One Durable Object read.
   */
  refused: protectedProcedure.handler(({ context }) =>
    meterFor(context.env.USAGE_METER, context.account.accountId)
      .refused(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .catch((error) => {
        // A nicety on top of the limit itself, which usage.get already says.
        console.error("Failed to read refused requests", error);
        return { since: null, days: [] };
      }),
  ),

  /**
   * The one Get started step nothing else can answer: has this account's own
   * app ever uploaded, as opposed to the customer dropping a file into our
   * dashboard? One Durable Object read and no Autumn call - the checklist's
   * other signal, cdn_requests, comes off the usage.get it already runs.
   *
   * "Uploaded" belongs to the account (POST /upload marks the account's
   * meter); "onboarded" to the person, whose questionnaire it is, so it stays
   * on their own meter.
   */
  onboarding: protectedProcedure.handler(async ({ context }) => {
    const { id: userId, createdAt } = context.session.user;
    const predatesOnboarding =
      new Date(createdAt).getTime() < ONBOARDING_SHIPPED_AT;
    const [uploaded, onboarded] = await Promise.all([
      apiUploadSeen(context.env, context.account.accountId),
      predatesOnboarding || readOnboarded(context.env, userId),
    ]);
    return { uploaded, onboarded };
  }),

  /**
   * The first-run questionnaire's answers. Name, picture and bucket name are
   * saved by the client through the endpoints that already own them; this
   * records the rest in PostHog, from the server so an ad blocker can't drop
   * it, and as person properties so every later event can be broken down by
   * them. Then it stops the questionnaire from showing again.
   */
  completeOnboarding: protectedProcedure
    .input(
      z.object({
        role: slug,
        useCases: z.array(slug).max(20),
        source: slug.nullable(),
        team: z.boolean().optional(),
        // Older clients still send it; the questionnaire no longer asks.
        bucketDescription: z.string().trim().max(280).optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const userId = context.session.user.id;
      const answers = {
        role: input.role,
        use_cases: input.useCases,
        source: input.source ?? "skipped",
        ...(input.team !== undefined && { team: input.team }),
      };
      await captureEvent("onboarding_completed", userId, {
        ...answers,
        bucket_description: input.bucketDescription || undefined,
        $set: answers,
      });
      await meterFor(context.env.USAGE_METER, userId).markOnboarded();
      return { success: true };
    }),

  /**
   * Settings > Activity > Logs: one page of the account's deliveries from the
   * Axiom delivery log, filtered there, newest first. `cursor` is the
   * previous page's nextCursor. The same filters drive the CSV export
   * (GET /api/activity/deliveries.csv, routes/activity.ts).
   */
  deliveries: protectedProcedure
    .input(activityFilters.extend({ cursor: z.string().max(200).nullable().default(null) }))
    .handler(async ({ context, input }) => {
      const { cursor, ...filters } = input;
      const page = await readActivityPage(context.env, context.account.accountId, filters, decodeCursor(cursor));
      return { ...page, pageSize: PAGE_SIZE, retentionDays: ACTIVITY_RETENTION_DAYS };
    }),

  /**
   * Every publicly served asset this account delivered recently, and every
   * video job it paid container time for. Two sources because they are billed
   * by two different mechanisms and held in two different places: deliveries
   * live in the account's UsageMeter instance, video jobs in D1, where
   * they are durable and where the timestamps that were billed already sit.
   */
  activity: protectedProcedure.handler(async ({ context }) => {
    const userId = context.account.accountId;
    const [deliveries, videoJobs] = await Promise.all([
      readDeliveries(context.env, userId),
      recentVideoJobs(userId),
    ]);
    return { deliveries, videoJobs, limit: MAX_EVENTS };
  }),
};

export const billingRouter = {
  /**
   * `returnTo: "get-started"` brings the onboarding's checkout back to the
   * dashboard, where an unfinished questionnaire picks up again; a fixed
   * choice rather than a URL, so this can't be made into an open redirect.
   */
  checkout: accountProcedure("billing")
    .input(z.object({ returnTo: z.enum(["get-started"]).optional() }).optional())
    .handler(async ({ context, input }) => {
      const paymentUrl = await startUpgradeCheckout(
        context.account.accountId,
        !DASHBOARD_ORIGIN ? undefined : input?.returnTo ? dashboardUrl.getStarted : dashboardUrl.upgraded,
      );
      return { paymentUrl };
    }),

  /** Card brand and last four, or null without one on file. */
  paymentMethod: accountProcedure("billing").handler(({ context }) =>
    getPaymentMethod(context.account.accountId),
  ),

  portal: accountProcedure("billing").handler(async ({ context }) => {
    const url = await openBillingPortal(
      context.account.accountId,
      planSettingsUrl,
    );
    return { url };
  }),
};
