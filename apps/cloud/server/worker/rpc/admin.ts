// The admin panel's server side (apps/cloud/admin). One place to see everything an
// account has done and to act on it, because the truth about a customer is
// spread across four systems that don't know about each other: D1,
// Autumn/Stripe, the account's UsageMeter durable object, and Attio.
//
// Everything here is behind `adminProcedure` (one account, named by
// ADMIN_USER_ID). The file browser, takedowns and account deletion are REST
// routes in routes/admin.ts, which apps/cloud/admin calls by URL.

import { ORPCError } from "@orpc/server";
import { and, desc, eq, gte, inArray, like, or, type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import { chunks, db } from "../../shared/db/index.js";
import { apikey, user } from "../../shared/db/schema/auth.js";
import { AGENT_EMAIL_DOMAIN, withoutUnclaimedHold } from "../lib/agent-account.js";
import { DASHBOARD_ORIGIN } from "../config.js";
import {
  type AttioPerson,
  findPersonByEmail,
  listWaitlist,
} from "../lib/attio.js";
import { auth } from "../lib/auth.js";
import { type CustomerData, ensureCustomer } from "../../shared/autumn.js";
import {
  type AdminBilling,
  getAdminBilling,
  getUsage,
  grantPlan,
} from "../lib/billing.js";
import { teamOf } from "../lib/account.js";
import { listAccountKeys } from "../lib/api-keys.js";
import { listBuckets } from "../lib/bucket.js";
import {
  degrade,
  pendingCdnRequests,
  readDeliveries,
  withPendingCdn,
} from "../lib/meter.js";
import { writeSuspended } from "../owner-cache.js";
import { recentVideoJobs } from "../video-jobs.js";
import type { Bindings } from "../bindings.js";
import { adminProcedure } from "./orpc.js";

/**
 * The fiche has to render even when one upstream is down: an Autumn outage
 * must not hide the buckets, and no CRM configured must not hide the account.
 */
const settle = <T>(promise: Promise<T>, fallback: T, label: string) =>
  degrade(promise, fallback, `read ${label} for the admin panel`);

/**
 * oRPC masks a plain thrown Error as a bare "Internal server error" - a sane
 * default for a customer-facing API, useless for the one person allowed in
 * here. Only ORPCError messages reach the client, so the reason a grant failed
 * (a plan id that doesn't exist, Autumn unreachable) has to be re-thrown as
 * one.
 */
async function grantPlanOrExplain(
  userId: string,
  planId: string,
  data: CustomerData,
): Promise<void> {
  try {
    await grantPlan(userId, planId, data);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new ORPCError("INTERNAL_SERVER_ERROR", {
      message: `Could not put the account on "${planId}": ${reason}`,
    });
  }
}

/**
 * `suspended` is one of better-auth's `additionalFields` (see lib/auth-instance.ts): it
 * comes back on every user the admin endpoints return, but the plugin types
 * their result as its own UserWithRole, which knows nothing about it.
 */
const DAY = 24 * 60 * 60 * 1000;
const PERIOD = { "24h": 1, "7d": 7, "30d": 30 } as const;
const period = z.enum(["any", "24h", "7d", "30d"]).default("any");
const ago = (days: number) => Date.now() - days * DAY;

export const listInput = z.object({
  /** Part of the email or the name. */
  search: z.string().trim().optional(),
  status: z.enum(["any", "active", "suspended", "banned", "agent"]).default("any"),
  joined: period,
  /** Last sign-in activity; "inactive" is nothing in 30 days, or never. */
  seen: z.enum(["any", "24h", "7d", "30d", "inactive"]).default("any"),
  apiKey: z.enum(["any", "yes", "no"]).default("any"),
  verified: z.enum(["any", "yes", "no"]).default("any"),
  sort: z.enum(["joined", "seen"]).default("joined"),
  limit: z.number().int().min(1).max(200).default(50),
  offset: z.number().int().min(0).default(0),
});

/**
 * When the account last used a session of its own. Sessions an admin opened
 * by impersonating are left out, or looking at an account would make it look
 * active. Only as old as the oldest session row still in D1.
 */
//
// Spelled out with table names rather than ${column}: in a SELECT list drizzle
// writes columns bare, and a bare "id" inside the subquery is the session's
// (or the key's), not the user's (worker/rpc/admin-list.test.ts).
const lastSeen = () =>
  sql<number | null>`(select max("session"."updated_at") from "session" where "session"."user_id" = "user"."id" and "session"."impersonated_by" is null)`;
const keyCount = () =>
  sql<number>`(select count(*) from "apikey" where "apikey"."reference_id" = "user"."id")`;

const AGENT = `%@${AGENT_EMAIL_DOMAIN}`;

/** The list's WHERE, one condition per filter set. */
function listFilters(input: z.output<typeof listInput>): SQL[] {
  const where: (SQL | undefined)[] = [];
  if (input.search) {
    const term = `%${input.search}%`;
    where.push(or(like(user.email, term), like(user.name, term)));
  }
  const banned = sql`coalesce(${user.banned}, 0) = 1`;
  if (input.status === "suspended") where.push(eq(user.suspended, true));
  if (input.status === "banned") where.push(banned);
  if (input.status === "agent") where.push(like(user.email, AGENT));
  if (input.status === "active")
    where.push(eq(user.suspended, false), sql`not ${banned}`, sql`${user.email} not like ${AGENT}`);
  if (input.joined !== "any") where.push(gte(user.createdAt, new Date(ago(PERIOD[input.joined]))));
  if (input.seen === "inactive") where.push(sql`coalesce(${lastSeen()}, 0) < ${ago(30)}`);
  else if (input.seen !== "any") where.push(sql`${lastSeen()} >= ${ago(PERIOD[input.seen])}`);
  if (input.apiKey !== "any") where.push(input.apiKey === "yes" ? sql`${keyCount()} > 0` : sql`${keyCount()} = 0`);
  if (input.verified !== "any") where.push(eq(user.emailVerified, input.verified === "yes"));
  return where.filter((w): w is SQL => !!w);
}

/** One page of the filtered list, and how many accounts match in all. */
export async function listAccounts(input: z.output<typeof listInput>) {
  const where = and(...listFilters(input));
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
        banned: user.banned,
        suspended: user.suspended,
        lastSeen: lastSeen(),
        apiKeys: keyCount(),
      })
      .from(user)
      .where(where)
      .orderBy(
        ...(input.sort === "seen"
          ? [sql`${lastSeen()} is null`, desc(lastSeen())]
          : [desc(user.createdAt)]),
      )
      .limit(input.limit)
      .offset(input.offset),
    db.select({ total: sql<number>`count(*)` }).from(user).where(where),
  ]);
  return {
    total,
    users: rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      banned: row.banned ?? false,
      lastSeen: row.lastSeen ? new Date(row.lastSeen).toISOString() : null,
    })),
  };
}

function isSuspended(account: unknown): boolean {
  return Boolean((account as { suspended?: unknown }).suspended);
}

type AdminSession = Awaited<
  ReturnType<typeof auth.api.listUserSessions>
>["sessions"][number];

/**
 * Flips service off (or back on) for an account. Three independent switches,
 * because three independent things authenticate a request:
 *
 * - `user.suspended` - what the admin UI lists and filters on
 * - `apikey.enabled` - verifyApiKey refuses a disabled key (KEY_DISABLED), so
 *   this costs nothing on the request path
 * - the KV owner record - the only thing the public CDN path consults
 *
 * A better-auth ban does none of these: its check runs when a *session* is
 * created, which the CDN and API keys never do.
 *
 * ponytail: un-suspending re-enables every key, including any the customer had
 * turned off themselves. Snapshot the previous per-key state if that ever
 * costs someone a key they meant to keep dead.
 */
async function setSuspended(
  env: Bindings,
  userId: string,
  suspended: boolean,
): Promise<void> {
  await db
    .update(user)
    .set({ suspended, updatedAt: new Date() })
    .where(eq(user.id, userId));
  await db
    .update(apikey)
    .set({ enabled: !suspended })
    .where(eq(apikey.referenceId, userId));

  const buckets = await listBuckets(userId);
  await writeSuspended(
    env.BUCKET_OWNERS,
    buckets.map(({ id }) => id),
    userId,
    suspended,
  );
}

type AdminUserDetail = {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
    createdAt: string;
    banned: boolean;
    banReason: string | null;
    banExpires: string | null;
    suspended: boolean;
  };
  buckets: Awaited<ReturnType<typeof listBuckets>>;
  apiKeys: Awaited<ReturnType<typeof listAccountKeys>>;
  team: Awaited<ReturnType<typeof teamOf>>;
  sessions: {
    id: string;
    createdAt: string;
    expiresAt: string;
    ipAddress: string | null;
    userAgent: string | null;
  }[];
  usage: Awaited<ReturnType<typeof getUsage>>;
  billing: AdminBilling | null;
  activity: {
    deliveries: Awaited<ReturnType<typeof readDeliveries>>;
    videoJobs: Awaited<ReturnType<typeof recentVideoJobs>>;
  };
  attio: AttioPerson | null;
};

export const adminRouter = {
  /**
   * The user list, filtered for moderation and for picking whom to
   * impersonate. Deliberately database-only: resolving each row's plan would
   * be one Autumn round trip per user, and the plan is one click away on the
   * fiche.
   */
  list: adminProcedure
    .input(listInput)
    .handler(({ input }) => listAccounts(input)),

  /**
   * Everything about one account, in one call. The four sources are read in
   * parallel and fail independently.
   *
   * `usage` comes from the same getUsage the customer's own plan tab uses,
   * pending meter count folded in the same way - so the admin can never be
   * looking at a different number from the one the customer is disputing.
   */
  get: adminProcedure
    .input(z.object({ userId: z.string().min(1) }))
    .handler(async ({ context, input }): Promise<AdminUserDetail> => {
      const { userId } = input;
      const account = await auth.api.getUser({
        headers: context.headers,
        query: { id: userId },
      });

      const customerData = { name: account.name, email: account.email };
      const [
        buckets,
        apiKeys,
        sessions,
        usage,
        pendingCdn,
        billing,
        deliveries,
        videoJobs,
        attio,
        team,
      ] = await Promise.all([
        settle(listBuckets(userId), [], "buckets"),
        settle(listAccountKeys(userId), [], "api keys"),
        settle<AdminSession[]>(
          auth.api
            .listUserSessions({ headers: context.headers, body: { userId } })
            .then(({ sessions }) => sessions),
          [],
          "sessions",
        ),
        getUsage(userId, customerData).then((u) => withoutUnclaimedHold(u, account.email)),
        settle(pendingCdnRequests(context.env, userId), 0, "pending usage"),
        settle(getAdminBilling(userId), null, "billing"),
        settle(readDeliveries(context.env, userId), [], "deliveries"),
        settle(recentVideoJobs(userId), [], "video jobs"),
        settle(findPersonByEmail(account.email), null, "Attio record"),
        settle(teamOf(userId), { members: [], memberOf: [] }, "team"),
      ]);

      return {
        user: {
          id: account.id,
          name: account.name,
          email: account.email,
          emailVerified: account.emailVerified,
          image: account.image ?? null,
          createdAt: new Date(account.createdAt).toISOString(),
          banned: account.banned ?? false,
          banReason: account.banReason ?? null,
          banExpires: account.banExpires
            ? new Date(account.banExpires).toISOString()
            : null,
          suspended: isSuspended(account),
        },
        buckets,
        apiKeys,
        team,
        sessions: sessions.map((session) => ({
          id: session.id,
          createdAt: new Date(session.createdAt).toISOString(),
          expiresAt: new Date(session.expiresAt).toISOString(),
          ipAddress: session.ipAddress ?? null,
          userAgent: session.userAgent ?? null,
        })),
        usage: withPendingCdn(usage, pendingCdn),
        billing,
        activity: { deliveries, videoJobs },
        attio,
      };
    }),

  /**
   * The cloud waitlist, with the accounts that already exist marked - so the
   * same person doesn't get granted access twice. One extra D1 query for
   * the whole page.
   */
  waitlist: adminProcedure.handler(async () => {
    const people = await listWaitlist();
    const emails = people
      .map((person) => person.email)
      .filter((email): email is string => Boolean(email));
    // The whole waitlist, past D1's 100 parameters per statement.
    const existing = (
      await Promise.all(
        chunks(emails).map((part) =>
          db
            .select({ id: user.id, email: user.email })
            .from(user)
            .where(inArray(user.email, part)),
        ),
      )
    ).flat();
    const accountByEmail = new Map(existing.map((row) => [row.email, row.id]));
    return people.map((person) => ({
      ...person,
      userId: person.email ? (accountByEmail.get(person.email) ?? null) : null,
    }));
  }),

  /**
   * Opens an account for someone off the waitlist, on the free plan, and mails
   * them a magic link.
   *
   * Deliberately does *not* put them on a paid plan. Every plan above free
   * prices overage, which Stripe will not open a subscription for without a
   * card on file - and nobody can enter that card on the customer's behalf. So
   * the admin's job stops at "the door is open"; choosing and paying for a plan
   * happens inside the app, by the person whose card it is.
   *
   * No password either: sign-in is a mailed code (see emailOTP in lib/auth-instance.ts),
   * and createUser without a password deliberately creates no credential
   * account. Creating the user here is also what makes the mail possible at
   * all - prod sets `disableSignUp`, so the OTP endpoint refuses to write to an
   * address it doesn't already know.
   */
  createUser: adminProcedure
    .input(
      z.object({
        email: z.email(),
        name: z.string().trim().min(1).max(120),
      }),
    )
    .handler(async ({ context, input }) => {
      const { user: created } = await auth.api.createUser({
        headers: context.headers,
        body: { email: input.email, name: input.name },
      });

      // Autumn's free plan is auto_enable, so creating the customer *is*
      // granting it. Not fatal: every metering call does this same getOrCreate,
      // so a failure here is repaired by the account's first request.
      const customerData = { name: created.name, email: created.email };
      await settle(
        ensureCustomer(created.id, customerData),
        undefined,
        "Autumn customer",
      );

      // A magic link rather than a sign-in code: this email is unsolicited, so
      // it gets read whenever they next open their inbox. A code expires in ten
      // minutes and would be dead by then; the link lasts a day (see
      // MAGIC_LINK_EXPIRY_HOURS in lib/auth-instance.ts).
      //
      // Reported rather than thrown: the account exists either way, and they
      // can always ask for a code from the sign-in form now that their address
      // is known. An error here would suggest nothing happened at all.
      let emailSent = true;
      try {
        await auth.api.signInMagicLink({
          // The endpoint is declared `requireHeaders` - it origin-checks the
          // caller - so a server-side call has to pass some along.
          headers: context.headers,
          body: {
            email: created.email,
            // Where the link drops them once the session cookie is set: the
            // customer dashboard, which is a trusted origin (the verify
            // endpoint origin-checks this value).
            callbackURL: DASHBOARD_ORIGIN || "/",
          },
        });
      } catch (error) {
        console.error("admin: failed to mail a sign-in link", error);
        emailSent = false;
      }

      return { userId: created.id, emailSent };
    }),

  /** Moves an existing account onto a plan by hand, comped (see grantPlan). */
  setPlan: adminProcedure
    .input(z.object({ userId: z.string().min(1), planId: z.string().min(1) }))
    .handler(async ({ input }) => {
      await grantPlanOrExplain(input.userId, input.planId, {});
      return { success: true };
    }),

  /** Service off. The account can still sign in and read its own data. */
  suspend: adminProcedure
    .input(z.object({ userId: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      await setSuspended(context.env, input.userId, true);
      return { success: true };
    }),

  unsuspend: adminProcedure
    .input(z.object({ userId: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      await setSuspended(context.env, input.userId, false);
      return { success: true };
    }),

  /**
   * Sign-in off, and every live session dropped (banUser revokes them). Does
   * not touch the CDN or API keys - `suspend` is the switch for that, and the
   * two are meant to be usable separately.
   */
  ban: adminProcedure
    .input(
      z.object({
        userId: z.string().min(1),
        reason: z.string().trim().max(500).optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      await auth.api.banUser({
        headers: context.headers,
        body: { userId: input.userId, banReason: input.reason },
      });
      return { success: true };
    }),

  unban: adminProcedure
    .input(z.object({ userId: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      await auth.api.unbanUser({
        headers: context.headers,
        body: { userId: input.userId },
      });
      return { success: true };
    }),
};
