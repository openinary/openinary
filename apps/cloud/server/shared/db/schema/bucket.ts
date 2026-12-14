import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * A user-facing "bucket" - really just a named prefix inside the single
 * real R2 bucket (see shared/tenant.ts: storage paths become
 * "ugc/{userId}/{bucketId}/..."). `active` marks which bucket the account
 * is currently viewing; exactly one row per user should have it set (see
 * worker/lib/bucket.ts for the invariant, enforced in application code rather than
 * a DB constraint since D1 runs no interactive transactions).
 *
 * `userId` intentionally isn't a `.references(() => user.id)` FK: doing so
 * requires importing schema/auth.ts from this file, and drizzle-kit's push
 * command can't resolve that cross-file ".js" specifier back to its ".ts"
 * source (unlike the app's own tsx/tsc build). Ownership is enforced in
 * application code instead - every query in worker/lib/bucket.ts filters by
 * `eq(bucket.userId, userId)`.
 */
export const bucket = sqliteTable("bucket", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(false),
  // The workspace's default bucket, shared by everyone on it (members land
  // there). None marked: the oldest one is (worker/lib/bucket.ts).
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  // Cached storage/cache footprint for this bucket alone - "cache/" has no
  // per-tenant R2 prefix (see r2-storage.ts's listCacheForTenant), so
  // recomputing this on every /storage/stats read would mean scanning the
  // entire cache/ directory across all tenants. Populated by the explicit
  // POST /storage/stats/recalculate and cache/clear routes, and (originals
  // only) by the admin panel's GET /admin/storage when a snapshot is stale.
  storageBytes: integer("storage_bytes")
    .notNull()
    .default(0),
  storageFileCount: integer("storage_file_count").notNull().default(0),
  cacheBytes: integer("cache_bytes").notNull().default(0),
  cacheFileCount: integer("cache_file_count").notNull().default(0),
  statsUpdatedAt: integer("stats_updated_at", { mode: "timestamp_ms" }),
  // "managed": originals under our R2 prefix. "external": originals in the
  // customer's own S3-compatible bucket, reached with the columns below;
  // derivatives stay in our R2 cache/ either way (worker/lib/external-bucket.ts).
  storage: text("storage").notNull().default("managed"),
  provider: text("provider"),
  endpoint: text("endpoint"),
  region: text("region"),
  bucketName: text("bucket_name"),
  prefix: text("prefix"),
  accessKeyId: text("access_key_id"),
  /** AES-GCM sealed (shared/bucket-secrets.ts), never the key itself. */
  secretEnc: text("secret_enc"),
  /** A bucketEnvironment of the same account, or null. Not an FK, as above. */
  environmentId: text("environment_id"),
}, (t) => [index("bucket_user_id_idx").on(t.userId)]);

/**
 * A label an account files its buckets under ("Production", "Archive"), with
 * one of ENVIRONMENT_COLORS. Purely for the dashboard: nothing is served or
 * billed differently. Deleting one leaves its buckets without an environment
 * (worker/lib/environment.ts).
 */
export const bucketEnvironment = sqliteTable("bucket_environment", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull().default("blue"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const ENVIRONMENT_COLORS = [
  "blue",
  "green",
  "amber",
  "red",
  "violet",
  "pink",
  "cyan",
  "grey",
] as const;
