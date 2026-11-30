import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Context as HonoContext, Hono } from "hono";
import {
  getDatabase,
  sql,
  type Selectable,
  type StorageBucketTable,
  type StorageProvider as StoredProvider,
} from "shared";
import type { BucketConnection, StorageProvider } from "@openinary/core/external-bucket";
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
import { DbVideoJobStore } from "./video-job-store";

// Every bucket this instance serves, each with its own storage client, video
// queue and media routes:
//   - the STORAGE_* bucket, when the environment configures one. It is never
//     written to the database and cannot be edited or removed from the
//     dashboard. While it exists it is the default.
//   - buckets connected from the dashboard (table storage_bucket, on SQLite
//     or Postgres like every table), their secret key encrypted
//     (bucket-secrets.ts).
//   - with neither, local disk, as before.
// The default bucket answers at the root (/t/..., /storage, ...); every
// dashboard bucket also answers under /b/{id}, so its URLs survive a change
// of default.

export type Provider = StorageProvider;

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const providersMatch: Same<StoredProvider, StorageProvider> = true;
void providersMatch;

type Row = Selectable<StorageBucketTable>;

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

export type BucketInput = BucketConnection & { publicUrl: string | null };

type Context = {
  storage: CloudStorage | null;
  queue: VideoJobQueue;
  app: Hono;
  /** The connection it was built from (a dashboard bucket's row, see connectionOf). */
  connection?: string;
};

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
    // The getter, not the database: nothing opens it before the queue runs.
    new DbVideoJobStore(getDatabase, intEnv("VIDEO_JOB_RETRY_MAX"), key),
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
  if (queuesRunning) startQueue(key, queue);
  return context;
}

/**
 * Starts a bucket's queue connected after boot. start() rejects only when the
 * database can't be opened; the queue then stays idle until the next restart
 * (the boot-time queues, started by startBucketQueues, exit instead).
 */
function startQueue(key: string, queue: VideoJobQueue): void {
  queue.start().catch((error: unknown) => {
    logger.error({ bucketId: key || "default", error: serializeError(error) }, "Could not start the bucket's video queue");
  });
}

async function forwardPresigned(bucketId: string, form: FormData, c: HonoContext) {
  const target = await bucketContext(bucketId);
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

const rowById = async (id: string): Promise<Row | undefined> =>
  (await getDatabase()).selectFrom("storage_bucket").selectAll().where("id", "=", id).executeTakeFirst();

/**
 * What a bucket's client is built from. Compared on every lookup, so a
 * connection replaced on another node sharing the Postgres database is picked
 * up here too (this node's own changes forget the context right away).
 */
const connectionOf = (row: Row) =>
  JSON.stringify([row.endpoint, row.region, row.bucket_name, row.prefix, row.public_url, row.access_key_id, row.secret_enc]);

function contextFor(row: Row): Context | null {
  const existing = contexts.get(row.id);
  const connection = connectionOf(row);
  if (existing?.connection === connection) return existing;
  if (existing) forget(row.id);
  try {
    const paths = enginePathsIn(bucketDir(row.id));
    // Local copies from an earlier run may be stale: the bucket is the cache.
    fs.rmSync(paths.cache, { recursive: true, force: true });
    const context = buildContext(row.id, clientFor(row), paths, `/b/${row.id}`);
    context.connection = connection;
    return context;
  } catch (error) {
    // Most likely BETTER_AUTH_SECRET changed: the secret no longer decrypts.
    logger.error({ bucketId: row.id, error: serializeError(error) }, "Bucket unavailable");
    return null;
  }
}

export const envBucketConfigured = () => getSharedStorage() !== null;

/** The bucket a /b/{id} request names, or null when there is no such bucket. */
export async function bucketContext(id: string): Promise<Context | null> {
  const row = await rowById(id);
  return row ? contextFor(row) : null;
}

// Resolved once, then on every change made through this module. On Postgres,
// where another node may change it, also every few seconds.
let defaultId: string | null | undefined;
let defaultReadAt = 0;
/** Bumped on every change, so a read that raced one doesn't cache a stale answer. */
let defaultGeneration = 0;
const SHARED_DEFAULT_TTL_MS = 5_000;

function forgetDefault(): void {
  defaultId = undefined;
  defaultGeneration++;
}

/** The connected bucket that is the default; null when it is STORAGE_* or local disk. */
export async function defaultBucketId(): Promise<string | null> {
  if (envBucketConfigured()) return null;
  const db = await getDatabase();
  const fresh =
    defaultId !== undefined &&
    (db.dialect === "sqlite" || Date.now() - defaultReadAt < SHARED_DEFAULT_TTL_MS);
  if (fresh) return defaultId!;
  const generation = defaultGeneration;
  const readAt = Date.now();
  const row = await db
    .selectFrom("storage_bucket")
    .select("id")
    .where("is_default", "=", 1)
    .executeTakeFirst();
  const id = row?.id ?? null;
  if (generation === defaultGeneration) {
    defaultId = id;
    defaultReadAt = readAt;
  }
  return id;
}

/** The context the root routes serve. */
export async function defaultContext(): Promise<Context> {
  if (!envBucketConfigured()) {
    const id = await defaultBucketId();
    const row = id ? await rowById(id) : undefined;
    const context = row && contextFor(row);
    if (context) return context;
  }
  return (
    contexts.get(ROOT_KEY) ?? buildContext(ROOT_KEY, getSharedStorage(), enginePaths, "")
  );
}

/**
 * Boot: starts the root queue and every dashboard bucket's, so pending jobs
 * resume. Rejects when the database can't be opened (server.ts exits then).
 */
export async function startBucketQueues(): Promise<void> {
  await defaultContext();
  const db = await getDatabase();
  for (const { id } of await db.selectFrom("storage_bucket").select("id").execute()) {
    await bucketContext(id);
  }
  // Set only now: a bucket connected from here on starts its own queue.
  queuesRunning = true;
  await Promise.all([...contexts.values()].map(({ queue }) => queue.start()));
}

/** For shutdown: stops every queue and hands its running jobs back to pending. */
export async function stopBucketQueues(): Promise<void> {
  await Promise.all([...contexts.values()].map(({ queue }) => queue.shutdown()));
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
  forgetDefault();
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
export async function listBuckets(): Promise<BucketView[]> {
  const rows = await (await getDatabase())
    .selectFrom("storage_bucket")
    .selectAll()
    .orderBy("created_at", "asc")
    .execute();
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

/** Saves a bucket once its credentials have passed the probe. */
export async function createBucket(input: BucketInput): Promise<BucketView> {
  const row = toRow(randomUUID(), input, Date.now(), 0);
  await check(row);
  await (await getDatabase()).insertInto("storage_bucket").values(row).execute();
  return view(row);
}

/** Renames, or replaces the connection (re-checked) when a secret key is given. */
export async function updateBucket(
  id: string,
  change: { name: string } | BucketInput,
): Promise<BucketView | null> {
  const existing = await rowById(id);
  if (!existing) return null;
  const db = await getDatabase();
  if (!("secretAccessKey" in change)) {
    await db.updateTable("storage_bucket").set({ name: change.name }).where("id", "=", id).execute();
    return view({ ...existing, name: change.name });
  }
  const row = toRow(id, change, existing.created_at, existing.is_default);
  await check(row);
  // The whole connection; id, created_at and is_default stay as they were.
  const { id: _id, ...connection } = row;
  await db.updateTable("storage_bucket").set(connection).where("id", "=", id).execute();
  forget(id);
  return view(row);
}

export async function setDefaultBucket(id: string): Promise<boolean> {
  if (!(await rowById(id))) return false;
  // One statement, so there is never zero or two defaults in between.
  await (await getDatabase())
    .updateTable("storage_bucket")
    .set({ is_default: sql<number>`CASE WHEN id = ${id} THEN 1 ELSE 0 END` })
    .execute();
  forgetDefault();
  return true;
}

/**
 * Disconnects a bucket: its row, credentials, jobs, the API keys limited to
 * it and its local scratch space go. Nothing in the bucket itself is touched.
 */
export async function deleteBucket(id: string): Promise<boolean> {
  const db = await getDatabase();
  const { numDeletedRows } = await db.deleteFrom("storage_bucket").where("id", "=", id).executeTakeFirst();
  if (Number(numDeletedRows) === 0) return false;
  await db.deleteFrom("video_jobs").where("bucket_id", "=", id).execute();
  // Keys limited to it could reach nothing any more; reconnecting the bucket
  // gives it a new id, so they would never work again either.
  await db
    .deleteFrom("apiKey")
    // The id alone (a UUID) whatever the JSON encoding of the metadata column.
    .where("metadata", "like", `%${id}%`)
    .execute();
  forget(id);
  fs.rmSync(bucketDir(id), { recursive: true, force: true });
  return true;
}
