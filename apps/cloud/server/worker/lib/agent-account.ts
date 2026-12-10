// What marks an account a coding agent opened and nobody has claimed yet
// (agent-provision.ts). Kept apart from the plugin so cron.ts and loops.ts,
// which load at Worker startup, never pull better-auth in with it.

import { and, like, lt } from "drizzle-orm";
import { db } from "../../shared/db/index.js";
import { user } from "../../shared/db/schema/auth.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export const AGENT_EMAIL_DOMAIN = "agents.openinary.invalid";
export const isAgentEmail = (email: string) => email.endsWith(`@${AGENT_EMAIL_DOMAIN}`);

/** An account nobody claimed is deleted this long after it was created (cron.ts). */
export const UNCLAIMED_DAYS = 7;
export const unclaimedDeletesAt = (createdAt: Date) =>
  new Date(createdAt.getTime() + UNCLAIMED_DAYS * DAY_MS);

/** Unclaimed accounts past UNCLAIMED_DAYS, for the daily cron. */
export async function expiredUnclaimed(): Promise<{ id: string; email: string }[]> {
  return db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(
      and(
        like(user.email, `%@${AGENT_EMAIL_DOMAIN}`),
        lt(user.createdAt, new Date(Date.now() - UNCLAIMED_DAYS * DAY_MS)),
      ),
    );
}
