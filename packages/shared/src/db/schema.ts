import type { JobStatus } from "@openinary/core/eta";
import type { StorageProvider } from "@openinary/core/external-bucket";
import type { ColumnType, Generated } from "kysely";

/**
 * Table types for Kysely, valid on both dialects. Where SQLite and Postgres
 * store a value differently (Better Auth's booleans and timestamps), the
 * select type is the union of both and the insert/update type is the one
 * form both accept:
 *
 * - booleans: SQLite 0/1, Postgres boolean. Write 0 or 1 as a bound
 *   parameter (Postgres parses '1'/'0' into a boolean column), read with `!!`.
 * - timestamps: SQLite ISO text (what Better Auth writes there; very old rows
 *   may hold epoch ms), Postgres timestamptz (a Date). Write an ISO string,
 *   read with `new Date(value)`.
 *
 * The app's own tables keep integer epoch-ms columns on both dialects
 * (BIGINT on Postgres, parsed back to number), so they read the same.
 */

/** Better Auth boolean: 0/1 on SQLite, boolean on Postgres. */
export type NullableDbBool = ColumnType<number | boolean | null, 0 | 1 | null | undefined, 0 | 1 | null>;

/** Better Auth timestamp: ISO text (or legacy epoch ms) on SQLite, Date on Postgres. */
export type DbTimestamp = ColumnType<Date | string | number, string, string>;
export type NullableDbTimestamp = ColumnType<
  Date | string | number | null,
  string | null | undefined,
  string | null
>;

/** A column with a database default: optional on insert. */
type WithDefault<T> = ColumnType<T, T | undefined, T>;

export interface UserTable {
  id: string;
  email: string;
  emailVerified: ColumnType<number | boolean, 0 | 1 | undefined, 0 | 1>;
  name: string;
  createdAt: DbTimestamp;
  updatedAt: DbTimestamp;
  image: string | null;
  role: string | null;
  banned: NullableDbBool;
  banReason: string | null;
  banExpires: NullableDbTimestamp;
}

export interface SessionTable {
  id: string;
  userId: string;
  expiresAt: DbTimestamp;
  token: string;
  createdAt: DbTimestamp;
  updatedAt: DbTimestamp;
  ipAddress: string | null;
  userAgent: string | null;
  impersonatedBy: string | null;
}

export interface AccountTable {
  id: string;
  userId: string;
  accountId: string;
  providerId: string;
  accessToken: string | null;
  refreshToken: string | null;
  idToken: string | null;
  accessTokenExpiresAt: NullableDbTimestamp;
  refreshTokenExpiresAt: NullableDbTimestamp;
  scope: string | null;
  password: string | null;
  createdAt: DbTimestamp;
  updatedAt: DbTimestamp;
}

export interface VerificationTable {
  id: string;
  identifier: string;
  value: string;
  expiresAt: DbTimestamp;
  createdAt: NullableDbTimestamp;
  updatedAt: NullableDbTimestamp;
}

export interface ApiKeyTable {
  id: string;
  name: string | null;
  start: string | null;
  prefix: string | null;
  key: string;
  referenceId: string;
  configId: WithDefault<string>;
  refillInterval: number | null;
  refillAmount: number | null;
  lastRefillAt: NullableDbTimestamp;
  enabled: ColumnType<number | boolean, 0 | 1 | undefined, 0 | 1>;
  rateLimitEnabled: ColumnType<number | boolean, 0 | 1 | undefined, 0 | 1>;
  rateLimitTimeWindow: number | null;
  rateLimitMax: number | null;
  requestCount: WithDefault<number>;
  remaining: number | null;
  lastRequest: NullableDbTimestamp;
  expiresAt: NullableDbTimestamp;
  createdAt: DbTimestamp;
  updatedAt: DbTimestamp;
  /** JSON text. */
  permissions: string | null;
  /** JSON text. */
  metadata: string | null;
}

export interface VideoJobsTable {
  id: string;
  file_path: string;
  params_json: string;
  cache_path: string;
  status: JobStatus;
  priority: WithDefault<number>;
  progress: WithDefault<number>;
  error: string | null;
  retry_count: WithDefault<number>;
  max_retries: WithDefault<number>;
  /** Epoch ms. */
  created_at: number;
  /** Epoch ms. */
  started_at: number | null;
  /** Epoch ms. */
  completed_at: number | null;
  /** The bucket whose queue owns the job: a storage_bucket id, "" for the STORAGE_* or local default. */
  bucket_id: WithDefault<string>;
}

/**
 * Buckets connected from the dashboard (the STORAGE_* one never lands here).
 * secret_enc is AES-256-GCM sealed with a key derived from BETTER_AUTH_SECRET
 * (apps/api config/bucket-secrets.ts), never the secret itself.
 */
export interface StorageBucketTable {
  id: string;
  name: string;
  provider: StorageProvider;
  endpoint: string | null;
  region: string;
  bucket_name: string;
  prefix: string | null;
  public_url: string | null;
  access_key_id: string;
  secret_enc: string;
  /** 0 or 1, an integer on both dialects. */
  is_default: WithDefault<number>;
  /** Epoch ms. */
  created_at: number;
}

/**
 * Log destinations connected from the dashboard: OTLP/HTTP endpoints that
 * receive one log record per delivery (apps/api config/log-destinations.ts).
 * headers_enc is the JSON list of headers, sealed like storage_bucket's
 * secret (AES-256-GCM, BETTER_AUTH_SECRET-derived key), since header values
 * are the credentials. The OTEL_* destination never lands here.
 */
export interface LogDestinationTable {
  id: string;
  name: string;
  /** A preset id from @openinary/core/log-destination, "otlp" for a custom one. */
  provider: string;
  endpoint: string;
  headers_enc: string;
  /** 0 or 1, an integer on both dialects. */
  enabled: WithDefault<number>;
  /** Epoch ms. */
  created_at: number;
}

/** app_state keys written by more than one module. */
export const APP_STATE_KEYS = {
  setupClaim: "setup_claim",
  credentialEmailsVerified: "credential_emails_verified",
  instanceId: "instance_id",
  firstStartedAt: "first_started_at",
  lastHeartbeatAt: "last_heartbeat_at",
  apiUploadSeen: "api_upload_seen",
  onboardingSince: "onboarding_since",
} as const;

/** Key/value settings and markers (secret_hash, instance_id, schema_version...). */
export interface AppStateTable {
  key: string;
  value: string;
}

export interface DeliveryLogTable {
  id: Generated<number>;
  /** Epoch ms. */
  t: number;
  path: string;
  kind: string;
  /** HTTP status. */
  status: number;
  /** JSON: bucket, cache outcome, size, duration, client, referrer, request id (apps/api activity-log.ts). Null on older lines. */
  meta: string | null;
}

export interface DeliveryCountsTable {
  /** Epoch ms, floored to the hour. */
  hour: number;
  kind: string;
  delivered: number;
  failed: number;
}

/**
 * Public deliveries per UTC day and file: the Home's "Most delivered" and its
 * transformations count. One row per file a day was delivered, upserted on
 * delivery, kept 60 days.
 */
export interface DeliveryPathsTable {
  /** Epoch ms, floored to the UTC day. */
  day: number;
  /** The bucket that served it: a storage_bucket id, "" for the default. */
  bucket: string;
  /** The original's path, transformation segment taken off. */
  path: string;
  delivered: number;
  /** Deliveries that had to make a new derivative (not served from cache). */
  transformed: number;
}

/**
 * What people did in the workspace (uploads, folder changes, keys, members,
 * buckets), newest last: the Home's activity feed. Recent entries only, the
 * oldest are pruned past EVENTS_LIMIT (apps/api utils/events.ts).
 */
export interface WorkspaceEventsTable {
  id: Generated<number>;
  /** Epoch ms. */
  t: number;
  /** A user id, an API key id, or null for the instance itself. */
  actor_id: string | null;
  /** Shown as is: a person's name, an API key's name. */
  actor_name: string;
  /** user, key or system. */
  actor_kind: string;
  /** upload, delete, folder.create, key.create, member.join... */
  action: string;
  /** What it was done to: a folder, a file, a key or bucket name. */
  target: string;
  /** Uploads in a row to one folder by one actor fold into one line. */
  count: WithDefault<number>;
  bucket_id: WithDefault<string>;
}

/** Someone invited to the instance, by a link only its token opens (apps/api routes/invitations.ts). */
export interface InvitationTable {
  id: string;
  /** SHA-256 of the link's token, hex: the token itself is never stored. */
  token_hash: string;
  email: string;
  /** admin, member or viewer. */
  role: string;
  invited_by: string | null;
  /** Epoch ms, as the rest. */
  created_at: number;
  expires_at: number;
  accepted_at: number | null;
  revoked_at: number | null;
}

/** Every table the instance owns, as Kysely sees them. */
export interface Schema {
  user: UserTable;
  session: SessionTable;
  account: AccountTable;
  verification: VerificationTable;
  apiKey: ApiKeyTable;
  video_jobs: VideoJobsTable;
  storage_bucket: StorageBucketTable;
  log_destination: LogDestinationTable;
  app_state: AppStateTable;
  delivery_log: DeliveryLogTable;
  delivery_counts: DeliveryCountsTable;
  delivery_paths: DeliveryPathsTable;
  workspace_events: WorkspaceEventsTable;
  invitation: InvitationTable;
}
