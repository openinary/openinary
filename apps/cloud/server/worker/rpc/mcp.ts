// Settings > AI & MCP and the consent screen: the agents the whole workspace
// connected, their recent calls, what agents may do here, and what the
// consent screen records (bucket, terms). worker/mcp/ enforces the settings.

import { ORPCError } from "@orpc/server";
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../shared/db/index.js";
import {
  oauthClient,
  oauthConsent,
  organization,
  user,
} from "../../shared/db/schema/auth.js";
import { bucket } from "../../shared/db/schema/bucket.js";
import { mcpAgent, mcpCall, mcpSettings } from "../../shared/db/schema/mcp.js";
import { MCP_TOOLS } from "../../shared/mcp-tools.js";
import { can } from "../../shared/permissions.js";
import { bucketsFor } from "../lib/account.js";
import { ownsBucket } from "../lib/bucket.js";
import { listEnvironments } from "../lib/environment.js";
import { policyOf } from "../mcp/policy.js";
import { revokeAgent } from "./agent.js";
import { accountProcedure, protectedProcedure } from "./orpc.js";

const RECENT_CALLS = 20;

async function orgIdOf(accountId: string) {
  const [row] = await db
    .select({ id: organization.id, name: organization.name })
    .from(organization)
    .where(eq(organization.ownerUserId, accountId));
  return row;
}

/**
 * Consents given on this workspace: by anyone on its team, or by the owner on
 * their own account (no team selected), which is the same workspace.
 */
const consentsOf = (accountId: string, orgId: string | undefined) =>
  orgId
    ? or(
        eq(oauthConsent.referenceId, orgId),
        and(isNull(oauthConsent.referenceId), eq(oauthConsent.userId, accountId)),
      )
    : and(isNull(oauthConsent.referenceId), eq(oauthConsent.userId, accountId));

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export const mcpRouter = {
  overview: protectedProcedure.handler(async ({ context }) => {
    const { accountId, role } = context.account;
    const org = await orgIdOf(accountId);
    const [policy, consents, stats, calls, [terms]] = await Promise.all([
      policyOf(accountId),
      db
        .select({
          id: oauthConsent.id,
          clientId: oauthConsent.clientId,
          name: oauthClient.name,
          connectedAt: oauthConsent.createdAt,
          userId: oauthConsent.userId,
          userName: user.name,
          userEmail: user.email,
          userImage: user.image,
          bucketId: mcpAgent.bucketId,
          bucketName: bucket.name,
        })
        .from(oauthConsent)
        .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
        .leftJoin(user, eq(user.id, oauthConsent.userId))
        .leftJoin(
          mcpAgent,
          and(
            eq(mcpAgent.accountId, accountId),
            eq(mcpAgent.userId, oauthConsent.userId),
            eq(mcpAgent.clientId, oauthConsent.clientId),
          ),
        )
        .leftJoin(
          bucket,
          and(eq(bucket.id, mcpAgent.bucketId), eq(bucket.userId, accountId)),
        )
        .where(consentsOf(accountId, org?.id))
        .orderBy(desc(oauthConsent.createdAt)),
      db
        .select({
          userId: mcpCall.userId,
          clientId: mcpCall.clientId,
          last: sql`max(${mcpCall.createdAt})`.mapWith(mcpCall.createdAt),
          week: sql<number>`sum(case when ${mcpCall.createdAt} > ${Date.now() - 7 * 24 * 60 * 60 * 1000} then 1 else 0 end)`.mapWith(Number),
        })
        .from(mcpCall)
        .where(eq(mcpCall.accountId, accountId))
        .groupBy(mcpCall.userId, mcpCall.clientId),
      db
        .select({
          id: mcpCall.id,
          at: mcpCall.createdAt,
          clientId: mcpCall.clientId,
          name: oauthClient.name,
          tool: mcpCall.tool,
          target: mcpCall.target,
          ok: mcpCall.ok,
        })
        .from(mcpCall)
        .leftJoin(oauthClient, eq(oauthClient.clientId, mcpCall.clientId))
        .where(eq(mcpCall.accountId, accountId))
        .orderBy(desc(mcpCall.createdAt))
        .limit(RECENT_CALLS),
      db
        .select({ at: mcpAgent.termsAcceptedAt, name: user.name, email: user.email })
        .from(mcpAgent)
        .innerJoin(user, eq(user.id, mcpAgent.userId))
        .where(eq(mcpAgent.accountId, accountId))
        .orderBy(sql`${mcpAgent.termsAcceptedAt} desc nulls last`)
        .limit(1),
    ]);
    const statOf = (userId: string | null, clientId: string) =>
      stats.find((s) => s.userId === userId && s.clientId === clientId);
    const me = context.session.user.id;
    return {
      canManage: can(role, "agent.manage"),
      allowAgents: policy.allowAgents,
      tools: MCP_TOOLS.map((t) => ({
        ...t,
        enabled: !policy.disabledTools.includes(t.name),
      })),
      agents: consents.map((a) => {
        const s = statOf(a.userId, a.clientId);
        return {
          id: a.id,
          clientId: a.clientId,
          name: a.name || "An agent",
          connectedAt: a.connectedAt.toISOString(),
          by: {
            name: a.userName || a.userEmail || "Someone",
            image: a.userImage ?? null,
            me: a.userId === me,
          },
          bucket: a.bucketName ?? null,
          lastCallAt: iso(s?.last),
          calls7d: s?.week ?? 0,
        };
      }),
      calls: calls.map((c) => ({
        id: c.id,
        at: c.at.toISOString(),
        clientId: c.clientId,
        agent: c.name || "An agent",
        tool: c.tool,
        target: c.target,
        ok: c.ok,
      })),
      lastTerms: terms?.at
        ? { name: terms.name || terms.email, at: terms.at.toISOString() }
        : null,
    };
  }),

  /** The workspace switch, or one tool on or off. */
  update: accountProcedure("agent.manage")
    .input(
      z.object({
        allowAgents: z.boolean().optional(),
        tool: z
          .object({
            name: z.enum(MCP_TOOLS.map((t) => t.name) as [string, ...string[]]),
            enabled: z.boolean(),
          })
          .optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const { tool } = input;
      // In SQL rather than read-then-write, so two admins toggling different
      // tools at once both land: the list minus this tool, plus it again when
      // it is being turned off.
      const without = sql`(select coalesce(json_group_array(value), '[]') from json_each(${mcpSettings.disabledTools}) where value != ${tool?.name})`;
      const disabled = tool
        ? tool.enabled
          ? without
          : sql`json_insert(${without}, '$[#]', ${tool.name})`
        : undefined;
      await db
        .insert(mcpSettings)
        .values({
          accountId: context.account.accountId,
          allowAgents: input.allowAgents ?? true,
          disabledTools: tool && !tool.enabled ? [tool.name] : [],
        })
        .onConflictDoUpdate({
          target: mcpSettings.accountId,
          set: {
            ...(input.allowAgents !== undefined && { allowAgents: input.allowAgents }),
            ...(disabled && { disabledTools: disabled }),
            updatedAt: new Date(),
          },
        });
      return { success: true };
    }),

  /** Disconnect an agent: your own, or anyone's on this workspace with agent.manage. */
  revoke: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const { accountId, role } = context.account;
      const org = await orgIdOf(accountId);
      const [consent] = await db
        .select({
          userId: oauthConsent.userId,
          clientId: oauthConsent.clientId,
          referenceId: oauthConsent.referenceId,
        })
        .from(oauthConsent)
        .where(and(eq(oauthConsent.id, input.id), consentsOf(accountId, org?.id)));
      if (!consent?.userId) throw new ORPCError("NOT_FOUND");
      if (consent.userId !== context.session.user.id && !can(role, "agent.manage")) {
        throw new ORPCError("FORBIDDEN", {
          message: "Only an owner or admin can disconnect someone else's agent.",
        });
      }
      await revokeAgent(consent.userId, consent.clientId, consent.referenceId);
      return { success: true };
    }),

  /** What the consent screen shows: the workspace, who acts, and its buckets. */
  consentContext: protectedProcedure.handler(async ({ context }) => {
    const { account, session } = context;
    const [org, buckets, environments] = await Promise.all([
      orgIdOf(account.accountId),
      bucketsFor(account),
      listEnvironments(account.accountId),
    ]);
    const [owner] = await db
      .select({ name: user.name, email: user.email })
      .from(user)
      .where(eq(user.id, account.accountId));
    return {
      workspace: org?.name || owner?.name || owner?.email || "your workspace",
      role: account.role,
      user: { name: session.user.name || session.user.email, image: session.user.image ?? null },
      buckets: buckets.map((b) => {
        const env = environments.find((e) => e.id === b.environmentId);
        return {
          id: b.id,
          name: b.name,
          active: b.active,
          environment: env ? { name: env.name, color: env.color } : null,
        };
      }),
    };
  }),

  /**
   * Recorded just before the consent itself: which bucket the agent works in
   * and that the terms were accepted. Allow stays disabled until they are.
   */
  prepareConsent: protectedProcedure
    .input(
      z.object({
        clientId: z.string().min(1),
        bucketId: z.string().min(1),
        acceptTerms: z.literal(true),
      }),
    )
    .handler(async ({ context, input }) => {
      const { accountId } = context.account;
      if (!(await ownsBucket(accountId, input.bucketId))) {
        throw new ORPCError("NOT_FOUND", { message: "That bucket is gone." });
      }
      const now = new Date();
      await db
        .insert(mcpAgent)
        .values({
          id: crypto.randomUUID(),
          accountId,
          userId: context.session.user.id,
          clientId: input.clientId,
          bucketId: input.bucketId,
          termsAcceptedAt: now,
        })
        .onConflictDoUpdate({
          target: [mcpAgent.accountId, mcpAgent.userId, mcpAgent.clientId],
          set: { bucketId: input.bucketId, termsAcceptedAt: now },
        });
      return { success: true };
    }),
};

