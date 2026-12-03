import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// The MCP server's own state, next to the hand-managed oauth_* tables (never
// pushed: shared/db/sql/20261203-mcp-settings.sql creates these by hand).
// `accountId` is the owner's user id, like every tenant key.

/** Per workspace: whether agents may call /mcp at all, and which tools are off. */
export const mcpSettings = pgTable("mcp_settings", {
  accountId: text("account_id").primaryKey(),
  allowAgents: boolean("allow_agents").notNull().default(true),
  disabledTools: text("disabled_tools")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * What the consent screen adds to an OAuth consent: the bucket the agent
 * works in and when the person accepted the MCP terms. One row per person,
 * agent (OAuth client) and workspace.
 */
export const mcpAgent = pgTable(
  "mcp_agent",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    userId: text("user_id").notNull(),
    clientId: text("client_id").notNull(),
    bucketId: text("bucket_id"),
    termsAcceptedAt: timestamp("terms_accepted_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("mcp_agent_who").on(t.accountId, t.userId, t.clientId)],
);

/** Recent tool calls, for Settings > AI & MCP. Pruned after 90 days (worker/mcp/log.ts). */
export const mcpCall = pgTable(
  "mcp_call",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    userId: text("user_id").notNull(),
    clientId: text("client_id").notNull(),
    tool: text("tool").notNull(),
    target: text("target"),
    ok: boolean("ok").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("mcp_call_recent").on(t.accountId, t.createdAt)],
);
