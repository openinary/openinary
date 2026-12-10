// Agent provisioning, on useautumn.com/auth.md's model: a coding agent opens a
// working Openinary Cloud account over plain HTTP, with no person and no
// browser, then the person claims it later from a link sent by email. Agent
// facing docs: apps/docs .../cloud/agent-setup.
//
// An unclaimed account is a real `user` whose address is a placeholder on
// AGENT_EMAIL_DOMAIN: everything (R2 prefix, Autumn customer, keys, teardown)
// already keys on a user id, so none of it needed to change. Claiming swaps
// the placeholder for the person's address. Unlike Autumn, the claim link only
// ever goes by email: clicking it is what proves the address the account takes.
//
// Rate limits and claim tokens are rows in better-auth's `verification` table,
// so this ships without a migration.

import { randomBytes, randomUUID } from "node:crypto";
import { FEATURES } from "@openinary/plans";
import { APIError } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import type { BetterAuthPlugin } from "better-auth";
import { and, count, eq, gt, like } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../shared/db/index.js";
import { verification } from "../../shared/db/schema/auth.js";
import {
  AGENT_PROVISION,
  AUTH_URL,
  DASHBOARD_ORIGIN,
  signUpClosed,
} from "../config.js";
import { DOCS_SITE_URL } from "@openinary/site";
import { AGENT_EMAIL_DOMAIN, isAgentEmail, unclaimedDeletesAt } from "./agent-account.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Accounts an agent may open, per IP and in total. */
export const PROVISION_LIMITS = { ipPerHour: 3, ipPerDay: 10, allPerHour: 50 };
/** Claim emails one account may send an hour: each is a mail to an address the agent typed. */
const CLAIM_EMAILS_PER_HOUR = 3;
const CLAIM_LINK_HOURS = 1;
/** Max the apiKey plugin allows. The key carries over to the claimed account unchanged. */
const KEY_DAYS = 365;

const freeOf = (id: string) => FEATURES.find((f) => f.id === id)?.free ?? 0;

/**
 * Usage booked in Autumn when an account opens and handed back when it is
 * claimed, so the normal Free plan leaves 100 MB and no video to an account
 * nobody has signed up for, with no check of its own on the upload or CDN path.
 *
 * ponytail: video allowances reset monthly, so an account opened just before
 * its reset gets Free's video for the rest of its 7 days, and a claim after a
 * reset hands back seconds that were never held. Give unclaimed accounts their
 * own Autumn plan if either ever matters.
 */
export const UNCLAIMED_HOLD = {
  storage_mb: freeOf("storage_mb") - 100,
  video_processing_seconds: freeOf("video_processing_seconds"),
} as const;

const sha256 = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** Pure: which limit, if any, a new account from this IP would cross. */
export function provisionRefusal(counts: { ipHour: number; ipDay: number; allHour: number }): string | null {
  if (counts.allHour >= PROVISION_LIMITS.allPerHour) return "Too many accounts were opened by agents in the last hour. Try again later.";
  if (counts.ipHour >= PROVISION_LIMITS.ipPerHour) return "Too many accounts from this network in the last hour. Try again later.";
  if (counts.ipDay >= PROVISION_LIMITS.ipPerDay) return "Too many accounts from this network today. Try again tomorrow.";
  return null;
}

async function countSince(identifier: string, sinceMs: number, prefix = false): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(verification)
    .where(
      and(
        prefix ? like(verification.identifier, `${identifier}%`) : eq(verification.identifier, identifier),
        gt(verification.createdAt, new Date(Date.now() - sinceMs)),
      ),
    );
  return row?.n ?? 0;
}

async function remember(identifier: string, value: string, ttlMs: number): Promise<void> {
  const now = new Date();
  await db.insert(verification).values({
    id: randomUUID(),
    identifier,
    value,
    expiresAt: new Date(now.getTime() + ttlMs),
    createdAt: now,
    updatedAt: now,
  });
}

const claimIdentifier = async (token: string) => `agent-claim:${await sha256(token)}`;

/** Books or hands back UNCLAIMED_HOLD (sign -1). */
async function hold(userId: string, sign: 1 | -1, data: { name?: string; email?: string } = {}) {
  const { trackFeature } = await import("../../shared/autumn.js");
  for (const [feature, value] of Object.entries(UNCLAIMED_HOLD)) {
    await trackFeature(userId, feature as keyof typeof UNCLAIMED_HOLD, sign * value, data);
  }
}

// auth.js is imported lazily and only through these two, whose return types
// are written out: auth's own type is inferred from this plugin, so letting
// TypeScript infer through it here would be circular.

/** The plaintext of a new key for the account's bucket. */
async function mintKey(userId: string, bucketId: string): Promise<string> {
  const { auth } = await import("./auth.js");
  const { key } = await auth.api.createApiKey({
    body: {
      userId,
      name: "Agent",
      expiresIn: (KEY_DAYS * DAY_MS) / 1000,
      metadata: { bucketId, createdBy: userId },
    },
  });
  return key;
}

/** The account an API key (x-api-key or Bearer) belongs to, if it is valid. */
async function keyOwner(headers: Headers): Promise<string | null> {
  const { apiKeyFrom } = await import("./identity.js");
  const { auth } = await import("./auth.js");
  const key = apiKeyFrom(headers);
  if (!key) return null;
  const verified = await auth.api.verifyApiKey({ body: { key } });
  return (verified.valid && verified.key?.referenceId) || null;
}

const wrap = (body: string) =>
  `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:420px;margin:0 auto;padding:24px;color:#111">${body}</div>`;

export const agentProvision = () =>
  ({
    id: "agent-provision",
    endpoints: {
      /** Opens an unclaimed account and hands the agent its API key. No auth. */
      agentProvision: createAuthEndpoint(
        "/agent/provision",
        { method: "POST", body: z.object({ name: z.string().trim().min(1).max(64) }) },
        async (ctx) => {
          if (!AGENT_PROVISION || signUpClosed) {
            throw new APIError("FORBIDDEN", {
              message: `Agents can't open accounts right now. Ask the person to sign up at ${DASHBOARD_ORIGIN}, then follow ${DOCS_SITE_URL}/cloud/agent-setup/index.md`,
            });
          }
          const ip = ctx.request?.headers.get("cf-connecting-ip") ?? "unknown";
          const byIp = `agent-provision:${await sha256(ip)}`;
          const refusal = provisionRefusal({
            ipHour: await countSince(byIp, HOUR_MS),
            ipDay: await countSince(byIp, DAY_MS),
            allHour: await countSince("agent-provision:", HOUR_MS, true),
          });
          if (refusal) throw new APIError("TOO_MANY_REQUESTS", { message: refusal });

          const created = await ctx.context.internalAdapter.createUser({
            email: `${randomUUID()}@${AGENT_EMAIL_DOMAIN}`,
            name: ctx.body.name,
            emailVerified: false,
          }, { method: "agent" });
          await remember(byIp, created.id, DAY_MS);

          const { getDefaultBucketId } = await import("./bucket.js");
          const bucketId = await getDefaultBucketId(created.id);
          await hold(created.id, 1, { name: ctx.body.name });

          const key = await mintKey(created.id, bucketId);
          const { captureEvent } = await import("./analytics.js");
          await captureEvent("agent_account_provisioned", created.id, { name: ctx.body.name });

          return ctx.json({
            api_key: key,
            bucket_id: bucketId,
            api_base: AUTH_URL,
            delivery_base: `${AUTH_URL}/b/${bucketId}`,
            deletes_at: unclaimedDeletesAt(created.createdAt).toISOString(),
            limits: { storage_mb: 100, video: false },
          });
        },
      ),

      /**
       * Emails the person a link to claim the account the calling key belongs
       * to. Answers the same whether or not the address already has an account,
       * so it can't be used to find out who has one: that address is told by
       * email instead.
       */
      agentStartClaim: createAuthEndpoint(
        "/agent/start-claim",
        { method: "POST", body: z.object({ email: z.string().trim().toLowerCase().email() }) },
        async (ctx) => {
          const userId = ctx.request ? await keyOwner(ctx.request.headers) : null;
          if (!userId) throw new APIError("UNAUTHORIZED", { message: "Send the account's API key as Authorization: Bearer <key>." });
          const account = await ctx.context.internalAdapter.findUserById(userId);
          if (!account || !isAgentEmail(account.email)) {
            throw new APIError("BAD_REQUEST", { message: "This account can't be claimed." });
          }

          const sent = `agent-claim-sent:${userId}`;
          const { sendEmail } = await import("./auth.js");
          if ((await countSince(sent, HOUR_MS)) >= CLAIM_EMAILS_PER_HOUR) {
            throw new APIError("TOO_MANY_REQUESTS", { message: "Too many claim emails for this account in the last hour. Try again later." });
          }
          const { email } = ctx.body;
          const { checkSignupEmail, isGmail } = await import("./arcjet.js");
          // Same rule as an email-code signup (auth-instance.ts): temp-mail
          // services rent out dot variants of their Gmail inboxes, so a link
          // that reaches one proves nothing. Gmail sign-ups go through Google.
          if (isGmail(email)) {
            throw new APIError("BAD_REQUEST", {
              message: "Gmail addresses can't claim an account by email yet. Use another address.",
            });
          }
          if (ctx.request) {
            if ((await checkSignupEmail(email, ctx.request.headers)).deny) {
              throw new APIError("BAD_REQUEST", { message: "This email address can't be used to sign up. Use a permanent address." });
            }
          }
          await remember(sent, email, HOUR_MS);

          const expiresAt = new Date(Date.now() + CLAIM_LINK_HOURS * HOUR_MS);
          if (await ctx.context.internalAdapter.findUserByEmail(email)) {
            await sendEmail({
              to: email,
              subject: "This address already has an Openinary account",
              text: `A coding agent asked to hand you the Openinary workspace "${account.name}", but ${email} already has an account, and a workspace can't be merged into one.\n\nAsk your agent to send the claim link to another address. If you didn't ask for this, ignore this email.`,
              html: wrap(`<p style="margin:0 0 16px;font-size:15px">A coding agent asked to hand you the Openinary workspace <b>${escapeHtml(account.name)}</b>, but ${escapeHtml(email)} already has an account, and a workspace can't be merged into one.</p>
    <p style="margin:0;font-size:13px;color:#666">Ask your agent to send the claim link to another address. If you didn't ask for this, ignore this email.</p>`),
            });
          } else {
            const token = randomBytes(32).toString("base64url");
            await remember(await claimIdentifier(token), JSON.stringify({ userId, email }), CLAIM_LINK_HOURS * HOUR_MS);
            const url = `${DASHBOARD_ORIGIN}/claim?token=${token}`;
            await sendEmail({
              to: email,
              subject: `Claim your Openinary workspace "${account.name}"`,
              text: `Your coding agent set up the Openinary workspace "${account.name}". Claim it to keep it; it is deleted ${unclaimedDeletesAt(account.createdAt).toDateString()} otherwise.\n\n${url}\n\nThe link works for ${CLAIM_LINK_HOURS} hour. If you didn't ask for this, ignore this email.`,
              html: wrap(`<p style="margin:0 0 16px;font-size:15px">Your coding agent set up the Openinary workspace <b>${escapeHtml(account.name)}</b>. Claim it to keep it; otherwise it is deleted on ${unclaimedDeletesAt(account.createdAt).toDateString()}.</p>
    <p style="margin:0 0 16px"><a href="${url}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#111;color:#fff;text-decoration:none;font-size:15px;font-weight:600">Claim workspace</a></p>
    <p style="margin:0;font-size:13px;color:#666">The link works for ${CLAIM_LINK_HOURS} hour. If you didn't ask for this, ignore this email.</p>`),
            });
          }
          return ctx.json({ sent_to: email, expires_at: expiresAt.toISOString() });
        },
      ),

      /**
       * The claim page's button (Turnstile-gated in auth-instance.ts): the
       * placeholder address becomes the person's, and they are signed in.
       */
      agentClaim: createAuthEndpoint(
        "/agent/claim",
        { method: "POST", body: z.object({ token: z.string().min(1) }) },
        async (ctx) => {
          const expired = () =>
            new APIError("BAD_REQUEST", { message: "This claim link expired or was already used. Ask your agent for a new one." });
          const identifier = await claimIdentifier(ctx.body.token);
          const [row] = await db
            .select()
            .from(verification)
            .where(and(eq(verification.identifier, identifier), gt(verification.expiresAt, new Date())));
          if (!row) throw expired();
          const { userId, email } = JSON.parse(row.value) as { userId: string; email: string };
          const account = await ctx.context.internalAdapter.findUserById(userId);
          if (!account || !isAgentEmail(account.email)) throw expired();
          if (await ctx.context.internalAdapter.findUserByEmail(email)) {
            throw new APIError("BAD_REQUEST", { message: `${email} already has an Openinary account. Ask your agent to send the claim link to another address.` });
          }
          await db.delete(verification).where(eq(verification.identifier, identifier));

          const claimed = await ctx.context.internalAdapter.updateUser(userId, {
            email,
            emailVerified: true,
            updatedAt: new Date(),
          });
          await hold(userId, -1, { name: claimed.name, email });
          const { announceNewAccount } = await import("./new-account.js");
          await announceNewAccount(claimed, ctx.request?.headers);
          const { captureEvent } = await import("./analytics.js");
          await captureEvent("agent_account_claimed", userId, {});

          const session = await ctx.context.internalAdapter.createSession(userId);
          await setSessionCookie(ctx, { session, user: claimed });
          return ctx.json({ claimed: true });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
