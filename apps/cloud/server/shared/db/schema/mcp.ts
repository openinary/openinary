import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// The MCP server's own state, next to the oauth_* tables in auth.ts.
// `accountId` is the owner's user id, like every tenant key.

/** Per workspace: whether agents may call /mcp at all, and which tools are off. */
export const mcpSettings = sqliteTable("mcp_settings", {
  accountId: text("account_id").primaryKey(),
  allowAgents: integer("allow_agents", { mode: "boolean" }).notNull().default(true),
  disabledTools: text("disabled_tools", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .$defaultFn(() => []),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/**
 * What the consent screen adds to an OAuth consent: the bucket the agent
 * works in and when the person accepted the MCP terms. One row per person,
 * agent (OAuth client) and workspace.
 */
export const mcpAgent = sqliteTable(
  "mcp_agent",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    userId: text("user_id").notNull(),
    clientId: text("client_id").notNull(),
    bucketId: text("bucket_id"),
    termsAcceptedAt: integer("terms_accepted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("mcp_agent_who").on(t.accountId, t.userId, t.clientId)],
);

/** Recent tool calls, for Settings > AI & MCP. Pruned after 90 days (worker/mcp/log.ts). */
export const mcpCall = sqliteTable(
  "mcp_call",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    userId: text("user_id").notNull(),
    clientId: text("client_id").notNull(),
    tool: text("tool").notNull(),
    target: text("target"),
    ok: integer("ok", { mode: "boolean" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (t) => [index("mcp_call_recent").on(t.accountId, t.createdAt)],
);
