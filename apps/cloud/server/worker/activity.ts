// Settings > Activity > Logs on Cloud: an account's deliveries, read from the
// Axiom dataset that is also the record the billing is reconciled against
// (lib/reconcile.ts), so the log a customer reads is the one we bill from.
//
// Without Axiom (local dev, or Axiom unreachable) it falls back to the last
// MAX_EVENTS deliveries UsageMeter keeps, filtered here, without pages: the
// tab degrades rather than going blank.

import { axiomDataset, axiomQueryEnabled, queryApl } from "./axiom.js";
import type { Bindings } from "./bindings.js";
import {
  type ActivityDelivery,
  type ActivityFilters,
  type Cursor,
  deliveriesApl,
  PAGE_SIZE,
  periodRange,
  toPage,
} from "./lib/activity-query.js";
import { readDeliveries } from "./lib/meter.js";

export type ActivityPage = {
  deliveries: ActivityDelivery[];
  nextCursor: string | null;
  /** "meter": the fallback, the last few hundred deliveries and no older pages. */
  source: "axiom" | "meter";
};

// When the Worker that ships to Axiom went live. The meter's deliveries before
// it are in no Axiom row, so they're shown after the Axiom ones.
// ponytail: temporary; the longest period is 30 days, so from 2027-01-08 no
// legacy row can match and this (and its use below) can go.
export const AXIOM_SINCE = Date.parse("2026-12-08T11:46:56Z");

/** The fallback: the meter's recent log, with the same filters applied in memory. */
async function fromMeter(
  env: Bindings,
  userId: string,
  filters: ActivityFilters,
): Promise<ActivityPage> {
  const { start } = periodRange(filters.period);
  const search = filters.search?.toLowerCase();
  const deliveries = (await readDeliveries(env, userId))
    .map((d, i): ActivityDelivery => ({ ...d, id: `${d.t}-m${i}` }))
    .filter(
      (d) =>
        d.t >= start &&
        (filters.status === "any" ||
          (filters.status === "ok" && d.s < 400) ||
          (filters.status === "4xx" && d.s >= 400 && d.s < 500) ||
          (filters.status === "5xx" && d.s >= 500)) &&
        (!filters.cache || d.c === filters.cache) &&
        (!filters.bucketId || d.b === filters.bucketId) &&
        (!search || d.p.toLowerCase().includes(search)),
    );
  return { deliveries, nextCursor: null, source: "meter" };
}

/** One page of `size` rows after `cursor`, newest first. */
export async function readActivityPage(
  env: Bindings,
  userId: string,
  filters: ActivityFilters,
  cursor: Cursor | null,
  size = PAGE_SIZE,
): Promise<ActivityPage> {
  if (!axiomQueryEnabled())
    return cursor
      ? { deliveries: [], nextCursor: null, source: "meter" }
      : fromMeter(env, userId, filters);
  const range = periodRange(filters.period);
  try {
    const rows = await queryApl(
      deliveriesApl({
        dataset: axiomDataset(),
        userId,
        filters,
        range,
        cursor,
        take: size + 1,
      }),
      new Date(range.start),
      new Date(range.end),
    );
    const page = toPage(rows, size);
    // The last Axiom page: the deliveries from before Axiom, still in the
    // meter, go underneath so the switch loses no history.
    if (!page.nextCursor) {
      const legacy = await fromMeter(env, userId, filters);
      page.deliveries.push(...legacy.deliveries.filter((d) => d.t < AXIOM_SINCE));
    }
    return { ...page, source: "axiom" };
  } catch (error) {
    console.error("%s", `Activity: Axiom read failed for ${userId}`, error);
    // A later page can't be answered from the meter; the first one can.
    return cursor ? Promise.reject(error) : fromMeter(env, userId, filters);
  }
}
