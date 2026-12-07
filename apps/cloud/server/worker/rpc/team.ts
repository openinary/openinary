// Teams: who is on the active account, invitations, and switching accounts.
// Membership changes go through better-auth's organization endpoints with the
// caller's headers, so the plugin applies its own role checks on top of ours.
// See lib/account.ts for what an account is.

import { ORPCError } from "@orpc/server";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../shared/db/index.js";
import {
  invitation,
  member,
  organization,
  session,
  user,
} from "../../shared/db/schema/auth.js";
import { teamsEnabledFor } from "../config.js";
import { findMembership, roleOnTeam } from "../lib/account.js";
import { can } from "../../shared/permissions.js";
import { auth } from "../lib/auth.js";
import { getPlan } from "../lib/billing.js";
import { protectedProcedure, publicProcedure, teamProcedure } from "./orpc.js";

/** Never "owner": there is exactly one, the account itself. */
const inviteRole = z.enum(["admin", "member", "viewer"]);

/**
 * When someone last used a session: their "Last active". In a one-table
 * select drizzle leaves columns unqualified, and the subquery would then read
 * `"id"` as the session's own: pass the id itself there.
 */
const lastActiveOf = (userId: typeof member.userId | string) =>
  sql<string | null>`(select max(${session.updatedAt}) from ${session} where ${session.userId} = ${userId})`;

export async function orgOf(accountId: string) {
  const [row] = await db
    .select({ id: organization.id, name: organization.name, logo: organization.logo })
    .from(organization)
    .where(eq(organization.ownerUserId, accountId));
  return row;
}

async function requireOrg(accountId: string) {
  const org = await orgOf(accountId);
  if (!org) throw new ORPCError("NOT_FOUND", { message: "No team yet" });
  return org;
}

async function rethrow<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    // better-auth's APIError carries a message worth showing (limit reached,
    // already a member, ...); oRPC would otherwise turn it into a bare 500.
    const message =
      (error as { body?: { message?: string } }).body?.message ??
      (error as Error).message;
    throw new ORPCError("BAD_REQUEST", { message });
  }
}

/**
 * The team behind an account, created on first use: the first invite, or
 * naming the team while onboarding. Only the owner gets here on a solo
 * account, since admins exist only in a team.
 */
export async function ensureOrg(accountId: string, name?: string) {
  const existing = await orgOf(accountId);
  if (existing) return existing;
  const [owner] = await db
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, accountId));
  const created = await rethrow(
    auth.api.createOrganization({
      body: {
        userId: accountId,
        name: name || owner?.name || owner?.email || "My team",
        slug: accountId.toLowerCase(),
        ownerUserId: accountId,
        keepCurrentActiveOrganization: true,
      },
    }),
  );
  if (!created) throw new ORPCError("INTERNAL_SERVER_ERROR");
  return { id: created.id, name: created.name, logo: null as string | null };
}

export const teamRouter = {
  /**
   * What the invitation page shows before anyone signs in: the team, who
   * invited, the role and the address it went to (so the right account signs
   * in). The id is the secret: it only travels in the email sent to that
   * address. Null once it is accepted, declined, revoked or expired.
   */
  invitationPreview: publicProcedure
    .input(z.object({ id: z.string().min(1).max(100) }))
    .handler(async ({ input }) => {
      const [row] = await db
        .select({
          teamName: organization.name,
          inviterName: user.name,
          inviterEmail: user.email,
          role: invitation.role,
          email: invitation.email,
        })
        .from(invitation)
        .innerJoin(organization, eq(organization.id, invitation.organizationId))
        .innerJoin(user, eq(user.id, invitation.inviterId))
        .where(
          and(
            eq(invitation.id, input.id),
            eq(invitation.status, "pending"),
            gt(invitation.expiresAt, new Date()),
          ),
        );
      if (!row) return null;
      return {
        teamName: row.teamName,
        inviterName: row.inviterName || row.inviterEmail,
        role: row.role === "admin" || row.role === "viewer" ? row.role : ("member" as const),
        email: row.email,
      };
    }),
  /** Everything the switcher and the Team tab need to decide what to show. */
  overview: protectedProcedure.handler(async ({ context }) => {
    const me = context.session.user;
    const memberships = await db
      .select({
        accountId: organization.ownerUserId,
        name: organization.name,
        logo: organization.logo,
        role: member.role,
      })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .where(eq(member.userId, me.id));
    const own = memberships.find((m) => m.accountId === me.id);

    const accounts = [
      // Null until the owner names it (General, onboarding): shown as "Ada's Workspace".
      { accountId: me.id, name: own?.name ?? null, logo: own?.logo ?? null, role: "owner" as const },
      ...memberships
        .filter((m) => m.accountId !== me.id && teamsEnabledFor(m.accountId))
        .map((m) => ({
          accountId: m.accountId,
          name: m.name as string | null,
          logo: m.logo,
          role: roleOnTeam(m.role),
        })),
    ];
    return {
      /** Whether this account can have a team at all (rollout gate). */
      enabled: teamsEnabledFor(context.account.accountId),
      current: context.account.accountId,
      role: context.account.role,
      accounts,
    };
  }),

  /** People on the active account, its pending invitations, and seats. */
  members: teamProcedure().handler(async ({ context }) => {
    const { accountId, role } = context.account;
    const org = await orgOf(accountId);
    const limit = (await getPlan(accountId)).seats;

    if (!org) {
      // No team yet: the owner alone. The org is created on first invite.
      const [owner] = await db
        .select({ name: user.name, email: user.email, image: user.image, lastActive: lastActiveOf(accountId) })
        .from(user)
        .where(eq(user.id, accountId));
      return {
        members: owner
          ? [{ id: null, userId: accountId, role: "owner", ...owner }]
          : [],
        invitations: [],
        seats: { used: 1, limit },
      };
    }

    const people = await db
      .select({
        id: member.id,
        userId: member.userId,
        role: member.role,
        name: user.name,
        email: user.email,
        image: user.image,
        lastActive: lastActiveOf(member.userId),
      })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(member.organizationId, org.id))
      .orderBy(asc(member.createdAt));

    const pending = await db
      .select({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
      })
      .from(invitation)
      .where(
        and(
          eq(invitation.organizationId, org.id),
          eq(invitation.status, "pending"),
        ),
      );
    const live = pending.filter((i) => i.expiresAt.getTime() > Date.now());

    return {
      members: people,
      // Emails of people not on the team yet: admins and the owner only.
      invitations: can(role, "member.manage")
        ? live.map((i) => ({ ...i, expiresAt: i.expiresAt.toISOString() }))
        : [],
      seats: { used: people.length + live.length, limit },
    };
  }),

  invite: teamProcedure("member.manage")
    .input(z.object({ email: z.string().trim().toLowerCase().email(), role: inviteRole }))
    .handler(async ({ context, input }) => {
      const { accountId } = context.account;
      if (input.email === context.session.user.email.toLowerCase()) {
        throw new ORPCError("BAD_REQUEST", { message: "That's you." });
      }
      const org = await ensureOrg(accountId);
      await rethrow(
        auth.api.createInvitation({
          headers: context.headers,
          body: {
            email: input.email,
            role: input.role,
            organizationId: org.id,
            resend: true,
          },
        }),
      );
      return { success: true };
    }),

  /** Names the team, creating it if the account has none yet (onboarding). */
  rename: teamProcedure("member.manage")
    .input(z.object({ name: z.string().trim().min(1).max(60) }))
    .handler(async ({ context, input }) => {
      const { accountId } = context.account;
      const org = await ensureOrg(accountId, input.name);
      if (org.name !== input.name) {
        await db.update(organization).set({ name: input.name }).where(eq(organization.id, org.id));
      }
      return { success: true };
    }),

  setRole: teamProcedure("member.manage")
    .input(z.object({ memberId: z.string(), role: inviteRole }))
    .handler(async ({ context, input }) => {
      const org = await requireOrg(context.account.accountId);
      await rethrow(
        auth.api.updateMemberRole({
          headers: context.headers,
          body: { memberId: input.memberId, role: input.role, organizationId: org.id },
        }),
      );
      return { success: true };
    }),

  remove: teamProcedure("member.manage")
    .input(z.object({ memberId: z.string() }))
    .handler(async ({ context, input }) => {
      const org = await requireOrg(context.account.accountId);
      await rethrow(
        auth.api.removeMember({
          headers: context.headers,
          body: { memberIdOrEmail: input.memberId, organizationId: org.id },
        }),
      );
      return { success: true };
    }),

  cancelInvitation: teamProcedure("member.manage")
    .input(z.object({ invitationId: z.string() }))
    .handler(async ({ context, input }) => {
      await requireOrg(context.account.accountId);
      await rethrow(
        auth.api.cancelInvitation({
          headers: context.headers,
          body: { invitationId: input.invitationId },
        }),
      );
      return { success: true };
    }),

  /** Settings > General: the active account's name and logo, as everyone in it sees them. */
  workspace: protectedProcedure.handler(async ({ context }) => {
    const { accountId } = context.account;
    const org = await orgOf(accountId);
    return { name: org?.name ?? null, logo: org?.logo ?? null };
  }),

  /** Someone on another person's account leaves it. The owner can't: they delete it instead. */
  leave: protectedProcedure.handler(async ({ context }) => {
    const { accountId, memberId } = context.account;
    if (!memberId) throw new ORPCError("BAD_REQUEST", { message: "You own this workspace." });
    const org = await requireOrg(accountId);
    await rethrow(
      auth.api.leaveOrganization({ headers: context.headers, body: { organizationId: org.id } }),
    );
    // Back on their own account, as after a removal.
    await rethrow(
      auth.api.setActiveOrganization({ headers: context.headers, body: { organizationId: null } }),
    );
    return { success: true };
  }),

  /** Switch the session to one's own account or a team account. */
  setActive: protectedProcedure
    .input(z.object({ accountId: z.string() }))
    .handler(async ({ context, input }) => {
      const me = context.session.user.id;
      let organizationId: string | null = null;
      if (input.accountId !== me) {
        const org = await orgOf(input.accountId);
        const membership = org && (await findMembership(me, org.id));
        if (!org || !membership || !teamsEnabledFor(input.accountId)) {
          throw new ORPCError("NOT_FOUND", { message: "Account not found" });
        }
        organizationId = org.id;
      }
      await rethrow(
        auth.api.setActiveOrganization({
          headers: context.headers,
          body: { organizationId },
        }),
      );
      return { success: true };
    }),
};
