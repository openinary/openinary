import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Context as HonoContext, Hono } from "hono";
import { getDb } from "shared";
import {
  CloudStorage,
  createStorageClient,
  enginePathsIn,
  logger,
  serializeError,
  VideoJobQueue,
  type EnginePaths,
} from "@openinary/core";
import { createMediaApp } from "../media-app";
import { decryptSecret, encryptSecret } from "./bucket-secrets";
import { getSharedStorage, getStorageConfigFromEnv } from "./storage";
import { SqliteVideoJobStore } from "./video-job-store";

// Every bucket this instance serves, each with its own storage client, video
// queue and media routes:
//   - the STORAGE_* bucket, when the environment configures one. It is never
//     written to the database and cannot be edited or removed from the
//     dashboard. While it exists it is the default.
//   - buckets connected from the dashboard (table storage_bucket), their
//     secret key encrypted (bucket-secrets.ts).
//   - with neither, local disk, as before.
// The default bucket answers at the root (/t/..., /storage, ...); every
// dashboard bucket also answers under /b/{id}, so its URLs survive a change
// of default.

export const PROVIDERS = [
  "aws",
  "r2",
  "b2",
  "hetzner",
  "digitalocean",
  "wasabi",
  "other",
] as const;
export type Provider = (typeof PROVIDERS)[number];

type Row = {
  id: string;
  name: string;
  provider: Provider;
  endpoint: string | null;
  region: string;
  bucket_name: string;
  prefix: string | null;
  public_url: string | null;
  access_key_id: string;
  secret_enc: string;
  is_default: number;
  created_at: number;
};

/** What the API shows of a bucket. Never the secret key. */
export type BucketView = {
  id: string;
  name: string;
  source: "env" | "dashboard";
  provider: Provider | null;
  endpoint: string | null;
  region: string;
  bucketName: string;
  prefix: string | null;
  publicUrl: string | null;
  /** The access key's last four characters, enough to tell keys apart. */
  accessKeyHint: string;
  isDefault: boolean;
  createdAt: string | null;
};

export type BucketInput = {
  name: string;
  provider: Provider;
  endpoint: string | null;
  region: string;
  bucketName: string;
  prefix: string;
  publicUrl: string | null;
  accessKeyId: string;
  secretAccessKey: string;
};

type Context = { storage: CloudStorage | null; queue: VideoJobQueue; app: Hono };

/** What an API key limited to the default bucket stores as its bucket. */
export const DEFAULT_BUCKET = "default";

/** The env/local default's key: its video jobs predate buckets and keep "". */
const ROOT_KEY = "";

const intEnv = (name: string): number | undefined => {
  const value = parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) ? value : undefined;
};

/** public/, cache/ and temp/ in the working directory (apps/api in the images). */
export const enginePaths = enginePathsIn(process.cwd());

const contexts = new Map<string, Context>();
let queuesRunning = false;

function buildContext(
  key: string,
  storage: CloudStorage | null,
  paths: EnginePaths,
  urlPrefix: string,
): Context {
  const queue = new VideoJobQueue(
    new SqliteVideoJobStore(getDb(), intEnv("VIDEO_JOB_RETRY_MAX"), key),
    storage,
    {
      paths,
      video: {
        maxConcurrent: intEnv("VIDEO_MAX_CONCURRENT"),
        ffmpegThreads: intEnv("VIDEO_FFMPEG_THREADS"),
        ffmpegNiceness: intEnv("VIDEO_FFMPEG_NICENESS"),
        cleanupHours: intEnv("VIDEO_JOB_CLEANUP_HOURS"),
        pollIntervalMs: intEnv("VIDEO_WORKER_POLL_INTERVAL_MS"),
      },
    },
  );
  const app = createMediaApp(
    {
      storage,
      queue,
      paths,
      apiSecret: process.env.API_SECRET,
      allowRemoteSource: process.env.ALLOW_REMOTE_SOURCE === "true",
    },
    urlPrefix,
    // The default bucket (the root /upload, where uploaders post) passes a
    // presigned upload on to the connected bucket its signature names.
    urlPrefix ? undefined : forwardPresigned,
  );
  for (const listener of completedListeners) queue.on("job:completed", listener);
  const context = { storage, queue, app };
  contexts.set(key, context);
  if (queuesRunning) queue.start();
  return context;
}

async function forwardPresigned(bucketId: string, form: FormData, c: HonoContext) {
  const target = bucketContext(bucketId);
  if (!target) return null;
  const url = new URL(c.req.url);
  url.pathname = "/upload";
  const headers = new Headers(c.req.raw.headers);
  // Re-encoded from the parsed form: its own boundary and length.
  headers.delete("content-type");
  headers.delete("content-length");
  return target.app.fetch(new Request(url, { method: "POST", headers, body: form }), c.env);
}

/** Local scratch space of a dashboard bucket: derivatives and staged originals. */
// In the OS temp dir, not the working directory: the Docker images run as
// `node` and only cache/, temp/, public/ and /app/data are writable there.
// Nothing in it needs to survive a restart, the bucket being the cache.
const bucketDir = (id: string) => path.join(os.tmpdir(), "openinary-buckets", id);

// Shared client options: no timeout by default, as for STORAGE_*.
const clientOptions = () => getStorageConfigFromEnv().clientOptions;

function clientFor(row: Row, options = clientOptions()): CloudStorage {
  const storage = createStorageClient(
    {
      region: row.region,
      endpoint: row.endpoint ?? undefined,
      bucketName: row.bucket_name,
      accessKeyId: row.access_key_id,
      secretAccessKey: decryptSecret(row.secret_enc, row.id),
      publicUrl: row.public_url ?? undefined,
      prefix: row.prefix ?? "",
    },
    options,
  );
  if (!storage) throw new Error("Incomplete bucket configuration");
  return storage;
}

const rowById = (id: string) =>
  getDb().prepare("SELECT * FROM storage_bucket WHERE id = ?").get(id) as Row | undefined;

function contextFor(row: Row): Context | null {
  const existing = contexts.get(row.id);
  if (existing) return existing;
  try {
    const paths = enginePathsIn(bucketDir(row.id));
    // Local copies from an earlier run may be stale: the bucket is the cache.
    fs.rmSync(paths.cache, { recursive: true, force: true });
    return buildContext(row.id, clientFor(row), paths, `/b/${row.id}`);
  } catch (error) {
    // Most likely BETTER_AUTH_SECRET changed: the secret no longer decrypts.
    logger.error({ bucketId: row.id, error: serializeError(error) }, "Bucket unavailable");
    return null;
  }
}

export const envBucketConfigured = () => getSharedStorage() !== null;

/** The bucket a /b/{id} request names, or null when there is no such bucket. */
export function bucketContext(id: string): Context | null {
  const row = rowById(id);
  return row ? contextFor(row) : null;
}

// Resolved once, then on every change made through this module.
let defaultId: string | null | undefined;

/** The connected bucket that is the default; null when it is STORAGE_* or local disk. */
export function defaultBucketId(): string | null {
  if (envBucketConfigured()) return null;
  defaultId ??=
    (
      getDb().prepare("SELECT id FROM storage_bucket WHERE is_default = 1").get() as
        | { id: string }
        | undefined
    )?.id ?? null;
  return defaultId;
}

/** The context the root routes serve. */
export function defaultContext(): Context {
  if (!envBucketConfigured()) {
    const id = defaultBucketId();
    const row = id ? rowById(id) : undefined;
    const context = row && contextFor(row);
    if (context) return context;
  }
  return (
    contexts.get(ROOT_KEY) ?? buildContext(ROOT_KEY, getSharedStorage(), enginePaths, "")
  );
}

/** Boot: starts the root queue and every dashboard bucket's, so pending jobs resume. */
export function startBucketQueues(): void {
  queuesRunning = true;
  defaultContext();
  for (const { id } of getDb().prepare("SELECT id FROM storage_bucket").all() as { id: string }[]) {
    bucketContext(id);
  }
  for (const { queue } of contexts.values()) queue.start();
}

export function stopBucketQueues(): void {
  for (const { queue } of contexts.values()) queue.stop();
}

type JobListener = Parameters<VideoJobQueue["on"]>[1];
const completedListeners: JobListener[] = [];

/** Listens to job:completed on every bucket's queue, present and future. */
export function onEveryJobCompleted(listener: JobListener): void {
  completedListeners.push(listener);
  for (const { queue } of contexts.values()) queue.on("job:completed", listener);
}

function forget(id: string): void {
  contexts.get(id)?.queue.stop();
  contexts.delete(id);
  defaultId = undefined;
}

const hint = (accessKeyId: string) => `…${accessKeyId.slice(-4)}`;

function view(row: Row): BucketView {
  return {
    id: row.id,
    name: row.name,
    source: "dashboard",
    provider: row.provider,
    endpoint: row.endpoint,
    region: row.region,
    bucketName: row.bucket_name,
    prefix: row.prefix,
    publicUrl: row.public_url,
    accessKeyHint: hint(row.access_key_id),
    isDefault: !envBucketConfigured() && row.is_default === 1,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/** The STORAGE_* bucket and every dashboard bucket, oldest first. */
export function listBuckets(): BucketView[] {
  const rows = getDb()
    .prepare("SELECT * FROM storage_bucket ORDER BY created_at ASC")
    .all() as Row[];
  const buckets = rows.map(view);
  if (envBucketConfigured()) {
    const { config } = getStorageConfigFromEnv();
    buckets.unshift({
      id: "env",
      name: "Environment",
      source: "env",
      provider: null,
      endpoint: config.endpoint ?? null,
      region: config.region,
      bucketName: config.bucketName,
      prefix: config.prefix ?? null,
      publicUrl: config.publicUrl ?? null,
      accessKeyHint: hint(config.accessKeyId),
      isDefault: true,
      createdAt: null,
    });
  }
  return buckets;
}

/**
 * Writes, lists and deletes a probe object with these credentials. Short
 * timeouts: a wrong endpoint must fail the form, not hang it.
 */
async function check(row: Row): Promise<void> {
  await clientFor(row, { connectionTimeout: 5_000, requestTimeout: 15_000 }).checkAccess();
}

function toRow(id: string, input: BucketInput, createdAt: number, isDefault: number): Row {
  return {
    id,
    name: input.name,
    provider: input.provider,
    endpoint: input.endpoint,
    region: input.region,
    bucket_name: input.bucketName,
    prefix: input.prefix,
    public_url: input.publicUrl,
    access_key_id: input.accessKeyId,
    secret_enc: encryptSecret(input.secretAccessKey, id),
    is_default: isDefault,
    created_at: createdAt,
  };
}

const UPSERT = `INSERT OR REPLACE INTO storage_bucket (
  id, name, provider, endpoint, region, bucket_name, prefix, public_url,
  access_key_id, secret_enc, is_default, created_at
) VALUES (
  @id, @name, @provider, @endpoint, @region, @bucket_name, @prefix, @public_url,
  @access_key_id, @secret_enc, @is_default, @created_at
)`;

/** Saves a bucket once its credentials have passed the probe. */
export async function createBucket(input: BucketInput): Promise<BucketView> {
  const row = toRow(randomUUID(), input, Date.now(), 0);
  await check(row);
  getDb().prepare(UPSERT).run(row);
  return view(row);
}

/** Renames, or replaces the connection (re-checked) when a secret key is given. */
export async function updateBucket(
  id: string,
  change: { name: string } | BucketInput,
): Promise<BucketView | null> {
  const existing = rowById(id);
  if (!existing) return null;
  if (!("secretAccessKey" in change)) {
    getDb().prepare("UPDATE storage_bucket SET name = ? WHERE id = ?").run(change.name, id);
    return view({ ...existing, name: change.name });
  }
  const row = toRow(id, change, existing.created_at, existing.is_default);
  await check(row);
  getDb().prepare(UPSERT).run(row);
  forget(id);
  return view(row);
}

export function setDefaultBucket(id: string): boolean {
  if (!rowById(id)) return false;
  getDb().transaction(() => {
    getDb().prepare("UPDATE storage_bucket SET is_default = 0").run();
    getDb().prepare("UPDATE storage_bucket SET is_default = 1 WHERE id = ?").run(id);
  })();
  defaultId = undefined;
  return true;
}

/**
 * Disconnects a bucket: its row, credentials, jobs, the API keys limited to
 * it and its local scratch space go. Nothing in the bucket itself is touched.
 */
export function deleteBucket(id: string): boolean {
  const { changes } = getDb().prepare("DELETE FROM storage_bucket WHERE id = ?").run(id);
  if (changes === 0) return false;
  getDb().prepare("DELETE FROM video_jobs WHERE bucket_id = ?").run(id);
  // Keys limited to it could reach nothing any more; reconnecting the bucket
  // gives it a new id, so they would never work again either.
  getDb()
    .prepare("DELETE FROM apiKey WHERE metadata LIKE ?")
    // The id alone (a UUID) whatever the JSON encoding of the metadata column.
    .run(`%${id}%`);
  forget(id);
  fs.rmSync(bucketDir(id), { recursive: true, force: true });
  return true;
}
