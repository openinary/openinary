// Runs the Axiom <-> Autumn reconciliation for one UTC day (the rules are in
// lib/reconcile.ts). Called by the daily cron for yesterday, and by
// GET /admin/reconcile for any day, which is how to try it by hand.

import { eq } from "drizzle-orm";
import { autumn } from "../shared/autumn.js";
import { db } from "../shared/db/index.js";
import { user } from "../shared/db/schema/auth.js";
import { aplDataset, queryApl } from "./axiom.js";
import {
  type AccountCount,
  compareCounts,
  type ReconcileReport,
  utcDay,
} from "./lib/reconcile.js";

/**
 * cdn_requests per account from the delivery log. Rows are first collapsed
 * on (user_id, event_id): a batch resent from UsageMeter's outbox after an
 * ambiguous failure is in Axiom twice, and must count once.
 */
async function axiomCounts(
  start: number,
  end: number,
): Promise<Map<string, AccountCount>> {
  const apl = [
    aplDataset(),
    `| where _time >= datetime(${new Date(start).toISOString()}) and _time < datetime(${new Date(end).toISOString()})`,
    "| summarize cdn = max(cdn_requests) by user_id, event_id",
    "| summarize cdn = sum(cdn), lines = count() by user_id",
  ].join("\n");
  const rows = await queryApl(apl, new Date(start), new Date(end));
  const counts = new Map<string, AccountCount>();
  for (const row of rows) {
    if (typeof row.user_id !== "string") continue;
    counts.set(row.user_id, {
      cdn: Number(row.cdn) || 0,
      lines: Number(row.lines) || 0,
    });
  }
  return counts;
}

// Autumn's ceiling (its default is 9, and it refuses more than 250): past
// maxGroups the remaining customers are lumped into one "Other" value, and
// then the per-customer fallback runs.
const MAX_GROUPS = 250;
const OTHER = "Other";

/** cdn_requests per customer that Autumn recorded in [start, end). */
async function autumnCounts(
  start: number,
  end: number,
  accountIds: () => Promise<string[]>,
) {
  const customRange = { start, end: end - 1 };
  const grouped = await autumn.events.aggregate({
    featureId: "cdn_requests",
    customRange,
    binSize: "day",
    groupBy: "$customer_id",
    maxGroups: MAX_GROUPS,
  });
  const counts = new Map<string, number>();
  let lumped = false;
  for (const bin of grouped.list) {
    for (const [id, value] of Object.entries(
      bin.groupedValues?.cdn_requests ?? {},
    )) {
      if (id === OTHER) {
        lumped = true;
        continue;
      }
      counts.set(id, (counts.get(id) ?? 0) + value);
    }
  }
  if (!lumped) return counts;

  // Too many customers for one grouped read: ask for every known account
  // that the grouped answer did not name, one by one.
  for (const id of await accountIds()) {
    if (counts.has(id)) continue;
    const { total } = await autumn.events.aggregate({
      customerId: id,
      featureId: "cdn_requests",
      customRange,
      binSize: "day",
    });
    const sum = total?.cdn_requests?.sum ?? 0;
    if (sum) counts.set(id, sum);
  }
  return counts;
}

/** Compares the UTC day containing `at`. Throws if either side can't be read. */
export async function reconcileDay(at: number): Promise<ReconcileReport> {
  const { start, end, label } = utcDay(at);
  const axiom = await axiomCounts(start, end);
  const autumnSide = await autumnCounts(start, end, async () => {
    const rows = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.suspended, false));
    return [...new Set([...axiom.keys(), ...rows.map((row) => row.id)])];
  });
  return compareCounts(label, axiom, autumnSide);
}
