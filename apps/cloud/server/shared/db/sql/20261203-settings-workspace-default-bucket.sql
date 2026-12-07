-- Settings > Buckets (dashboard v3.1): a default bucket shared by the whole
-- workspace. Where members land, and what a new API key is offered first.
-- With none marked, the oldest bucket is the default (worker/lib/bucket.ts).
-- Additive only, applied by hand (drizzle-kit push would drop the oauth tables).

ALTER TABLE bucket ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false;
