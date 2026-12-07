import { bigint, index, integer, pgTable, text } from "drizzle-orm/pg-core";

/**
 * The Home's activity feed: who uploaded, deleted, made a folder, created or
 * revoked a key, joined, connected a bucket. Recent entries only: the
 * oldest past EVENTS_LIMIT per account are pruned (worker/lib/events.ts).
 * Written best effort, an action never fails because of its line here.
 */
export const workspaceEvent = pgTable(
  "workspace_event",
  {
    id: text("id").primaryKey(),
    /** The account owner's user id, like every tenant key. */
    accountId: text("account_id").notNull(),
    /** Epoch ms. */
    t: bigint("t", { mode: "number" }).notNull(),
    /** A user id, an OAuth client id for an agent, null otherwise. */
    actorId: text("actor_id"),
    actorName: text("actor_name").notNull(),
    /** user, agent, key or app. */
    actorKind: text("actor_kind").notNull(),
    action: text("action").notNull(),
    target: text("target").notNull(),
    /** Uploads in a row to one folder by one actor fold into one line. */
    count: integer("count").notNull().default(1),
    bucketId: text("bucket_id").notNull().default(""),
  },
  (table) => [index("workspace_event_account_t_idx").on(table.accountId, table.t)],
);
