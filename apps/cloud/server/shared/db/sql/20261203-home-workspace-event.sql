-- Lot 3 (Home): the activity feed's events. Additive only.
CREATE TABLE IF NOT EXISTS "workspace_event" (
  "id" text PRIMARY KEY,
  "account_id" text NOT NULL,
  "t" bigint NOT NULL,
  "actor_id" text,
  "actor_name" text NOT NULL,
  "actor_kind" text NOT NULL,
  "action" text NOT NULL,
  "target" text NOT NULL,
  "count" integer NOT NULL DEFAULT 1,
  "bucket_id" text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS "workspace_event_account_t_idx" ON "workspace_event" ("account_id", "t");
