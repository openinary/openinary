// What marks an account a coding agent opened and nobody has claimed yet
// (agent-provision.ts). Kept apart from the plugin so cron.ts and loops.ts,
// which load at Worker startup, never pull better-auth in with it.

import { FEATURES } from "@openinary/plans";
import { and, like, lt } from "drizzle-orm";
import { db } from "../../shared/db/index.js";
import { user } from "../../shared/db/schema/auth.js";
import type { UsageSummary } from "./billing.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export const AGENT_EMAIL_DOMAIN = "agents.openinary.invalid";
export const isAgentEmail = (email: string) => email.endsWith(`@${AGENT_EMAIL_DOMAIN}`);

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

/**
 * The usage an unclaimed account actually has: the hold is booked as usage in
 * Autumn, so without this 2 test images read as 413 MB of 512 and video as
 * 5 min of 5. Takes it off both used and granted, which leaves remaining (what
 * Autumn enforces) untouched. Display only.
 */
export function withoutUnclaimedHold(summary: UsageSummary, email: string | null | undefined): UsageSummary {
  if (!email || !isAgentEmail(email)) return summary;
  const features = { ...summary.features };
  for (const [id, held] of Object.entries(UNCLAIMED_HOLD) as [keyof typeof UNCLAIMED_HOLD, number][]) {
    const f = features[id];
    if (!f || f.unlimited) continue;
    features[id] = { ...f, granted: Math.max(0, f.granted - held), used: Math.max(0, f.used - held) };
  }
  return { ...summary, features };
}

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
