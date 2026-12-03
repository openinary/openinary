// What a workspace lets its agents do (Settings > AI & MCP), and the call log
// that page reads. Checked on every /mcp request and on every media request an
// agent's token makes, so the switches hold server-side, not only in the UI.

import { and, eq, lt } from "drizzle-orm";
import { db } from "../../shared/db/index.js";
import { mcpAgent, mcpCall, mcpSettings } from "../../shared/db/schema/mcp.js";
import type { McpToolName } from "../../shared/mcp-tools.js";

export type McpPolicy = { allowAgents: boolean; disabledTools: string[] };

const DEFAULT: McpPolicy = { allowAgents: true, disabledTools: [] };

export async function policyOf(accountId: string): Promise<McpPolicy> {
  const [row] = await db
    .select({
      allowAgents: mcpSettings.allowAgents,
      disabledTools: mcpSettings.disabledTools,
    })
    .from(mcpSettings)
    .where(eq(mcpSettings.accountId, accountId));
  return row ?? DEFAULT;
}

export const mayCall = (policy: McpPolicy, tool: McpToolName) =>
  policy.allowAgents && !policy.disabledTools.includes(tool);

/** The bucket picked on the consent screen, if any. */
export async function pinnedBucketOf(accountId: string, userId: string, clientId: string) {
  const [row] = await db
    .select({ bucketId: mcpAgent.bucketId })
    .from(mcpAgent)
    .where(
      and(
        eq(mcpAgent.accountId, accountId),
        eq(mcpAgent.userId, userId),
        eq(mcpAgent.clientId, clientId),
      ),
    );
  return row?.bucketId ?? null;
}

export type CallRecord = {
  accountId: string;
  userId: string;
  clientId: string;
  tool: McpToolName;
  target: string | null;
  ok: boolean;
};

const KEEP_DAYS = 90;

/** Fire and forget (waitUntil): a failed log line never fails the tool call. */
export async function logCall(call: CallRecord): Promise<void> {
  try {
    await db.insert(mcpCall).values({ id: crypto.randomUUID(), ...call });
    // ponytail: pruning rides on ~1 call in 50; a cron if the table ever grows.
    if (Math.random() < 0.02) {
      await db
        .delete(mcpCall)
        .where(
          and(
            eq(mcpCall.accountId, call.accountId),
            lt(mcpCall.createdAt, new Date(Date.now() - KEEP_DAYS * 86_400_000)),
          ),
        );
    }
  } catch (error) {
    console.error("mcp call log failed", error);
  }
}
