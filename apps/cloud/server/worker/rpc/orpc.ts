import { ORPCError, os } from "@orpc/server";
import { isAdmin, teamsEnabledFor } from "../config.js";
import { type Action, can } from "../../shared/permissions.js";
import { identityOfSession } from "../lib/identity.js";
import type { Context } from "./context.js";

const o = os.$context<Context>();

/** No session needed: only for what a link's holder may see (an invitation's preview). */
export const publicProcedure = o;

export const protectedProcedure = o.use(async ({ context, next }) => {
  if (!context.session?.user) {
    throw new ORPCError("UNAUTHORIZED");
  }
  return next({
    context: {
      session: context.session,
      // The account this session acts on: its own, or a team it joined.
      account: await identityOfSession(context.session),
    },
  });
});

/** Signed in, and the caller's role on the active account allows `action`. */
export const accountProcedure = (action: Action) =>
  protectedProcedure.use(async ({ context, next }) => {
    if (!can(context.account.role, action)) {
      throw new ORPCError("FORBIDDEN", {
        message: "Your role on this account doesn't allow that.",
      });
    }
    return next();
  });

/** accountProcedure (or protectedProcedure), and the account is in the teams rollout. */
export const teamProcedure = (action?: Action) =>
  (action ? accountProcedure(action) : protectedProcedure).use(
    async ({ context, next }) => {
      if (!teamsEnabledFor(context.account.accountId)) throw new ORPCError("FORBIDDEN");
      return next();
    },
  );

/**
 * The admin panel's gate (apps/cloud/admin). Same isAdmin as the /admin/* REST
 * routes and better-auth's admin plugin, so none of them can disagree about
 * who is allowed in.
 */
export const adminProcedure = protectedProcedure.use(async ({ context, next }) => {
  if (!isAdmin(context.session.user.id)) {
    throw new ORPCError("FORBIDDEN");
  }
  return next();
});
