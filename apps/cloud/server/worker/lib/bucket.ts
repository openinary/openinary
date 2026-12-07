import { randomUUID } from "node:crypto";
import { ORPCError } from "@orpc/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../../shared/db/index.js";
import { bucket } from "../../shared/db/schema/bucket.js";
import type { BucketConnection } from "@openinary/core/external-bucket";
import { sealConnection } from "./external-bucket.js";
import type { SealedConnection } from "../../shared/external-connection.js";

export type Bucket = {
  id: string;
  name: string;
  active: boolean;
  /** The workspace's default bucket: exactly one per account. */
  isDefault: boolean;
  createdAt: string;
  /** Cached footprint, refreshed only by POST /storage/stats/recalculate - see shared/db/schema/bucket.ts. */
  storageBytes: number;
  storageFileCount: number;
  /** Cached transformations, measured with the footprint. */
  cacheBytes: number;
  cacheFileCount: number;
  /** When the footprint above was last measured, null if never. */
  statsUpdatedAt: string | null;
  /** The account's environment this bucket is filed under (lib/environment.ts). */
  environmentId: string | null;
  /** Where originals live. Connection details for "external", never the secret key. */
  storage: "managed" | "external";
  connection: {
    provider: string | null;
    endpoint: string | null;
    region: string | null;
    bucketName: string | null;
    prefix: string | null;
    /** The access key's last four characters. */
    accessKeyHint: string;
  } | null;
};

/** The columns listBuckets exposes; kept in one place so insert and select can't drift. */
const bucketColumns = {
  id: bucket.id,
  name: bucket.name,
  active: bucket.active,
  isDefault: bucket.isDefault,
  createdAt: bucket.createdAt,
  storageBytes: bucket.storageBytes,
  storageFileCount: bucket.storageFileCount,
  cacheBytes: bucket.cacheBytes,
  cacheFileCount: bucket.cacheFileCount,
  statsUpdatedAt: bucket.statsUpdatedAt,
  environmentId: bucket.environmentId,
  storage: bucket.storage,
  provider: bucket.provider,
  endpoint: bucket.endpoint,
  region: bucket.region,
  bucketName: bucket.bucketName,
  prefix: bucket.prefix,
  accessKeyId: bucket.accessKeyId,
};

function shape({
  provider,
  endpoint,
  region,
  bucketName,
  prefix,
  accessKeyId,
  storage,
  ...row
}: {
  id: string;
  name: string;
  active: boolean;
  isDefault: boolean;
  createdAt: Date;
  storageBytes: number;
  storageFileCount: number;
  cacheBytes: number;
  cacheFileCount: number;
  statsUpdatedAt: Date | null;
  environmentId: string | null;
  storage: string;
  provider: string | null;
  endpoint: string | null;
  region: string | null;
  bucketName: string | null;
  prefix: string | null;
  accessKeyId: string | null;
}): Bucket {
  const external = storage === "external";
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    statsUpdatedAt: row.statsUpdatedAt?.toISOString() ?? null,
    storage: external ? "external" : "managed",
    connection: external
      ? {
          provider,
          endpoint,
          region,
          bucketName,
          prefix,
          accessKeyHint: `…${(accessKeyId ?? "").slice(-4)}`,
        }
      : null,
  };
}

export async function ownsBucket(
  userId: string,
  bucketId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: bucket.id })
    .from(bucket)
    .where(and(eq(bucket.id, bucketId), eq(bucket.userId, userId)));
  return Boolean(row);
}

/** Throws NOT_FOUND unless the bucket exists *and* belongs to this account. */
export async function assertOwnsBucket(
  userId: string,
  bucketId: string,
): Promise<void> {
  if (!(await ownsBucket(userId, bucketId))) {
    throw new ORPCError("NOT_FOUND", { message: "Bucket not found" });
  }
}

/**
 * The bucket an API key is pinned to (its `metadata.bucketId`), or null for a
 * key minted before keys were scoped. better-auth hands metadata back parsed.
 */
export function bucketIdOf(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const value = (metadata as Record<string, unknown>).bucketId;
  return typeof value === "string" ? value : null;
}

async function insertBucket(
  userId: string,
  name: string,
  active: boolean,
  external?: BucketConnection,
): Promise<Bucket & { sealed?: SealedConnection }> {
  const id = randomUUID();
  const sealed = external && (await sealConnection(id, external));
  const [row] = await db
    .insert(bucket)
    .values({ id, userId, name, active, ...sealed?.columns })
    .returning(bucketColumns);
  return { ...shape(row), sealed: sealed?.sealed };
}

/**
 * A bucket whose originals live in the customer's storage (probe first).
 * Returns the sealed connection for the caller to publish.
 */
export async function createExternalBucket(
  userId: string,
  input: BucketConnection,
): Promise<{ bucket: Bucket; sealed: SealedConnection }> {
  const { sealed, ...bucket } = await insertBucket(userId, input.name, false, input);
  if (!sealed) throw new Error("External bucket created without a connection");
  return { bucket, sealed };
}

/** Replaces an external bucket's connection (probed first). */
export async function updateExternalBucket(
  userId: string,
  bucketId: string,
  input: BucketConnection,
): Promise<SealedConnection> {
  const [row] = await db
    .select({ storage: bucket.storage })
    .from(bucket)
    .where(and(eq(bucket.id, bucketId), eq(bucket.userId, userId)));
  if (row?.storage !== "external") {
    throw new ORPCError("NOT_FOUND", { message: "External bucket not found" });
  }
  const { columns, sealed } = await sealConnection(bucketId, input);
  await db
    .update(bucket)
    .set({ name: input.name, ...columns })
    .where(and(eq(bucket.id, bucketId), eq(bucket.userId, userId)));
  return sealed;
}

/** Every bucket for a user, oldest first. Lazily creates a default "Main" bucket the first time a user is seen. */
export async function listBuckets(userId: string): Promise<Bucket[]> {
  const rows = await db
    .select(bucketColumns)
    .from(bucket)
    .where(eq(bucket.userId, userId))
    .orderBy(asc(bucket.createdAt));

  if (rows.length === 0) {
    // The first requests of a new account arrive together (the dashboard
    // loads several queries at once), and each used to insert its own "Main".
    // One id per account makes them all target the same row: the primary key
    // keeps the first, the others do nothing, and everyone reads that one.
    await db
      .insert(bucket)
      .values({ id: await defaultBucketId(userId), userId, name: "Main", active: true })
      .onConflictDoNothing();
    return listBuckets(userId);
  }
  // None marked yet (accounts from before defaults): the oldest one is.
  const marked = rows.some((r) => r.isDefault);
  return rows.map((r, i) => shape({ ...r, isDefault: marked ? r.isDefault : i === 0 }));
}

/** The workspace's default bucket. */
export async function getDefaultBucketId(userId: string): Promise<string> {
  const buckets = await listBuckets(userId);
  return (buckets.find((b) => b.isDefault) ?? buckets[0]).id;
}

export async function setDefaultBucket(userId: string, bucketId: string): Promise<void> {
  await assertOwnsBucket(userId, bucketId);
  await db.update(bucket).set({ isDefault: false }).where(eq(bucket.userId, userId));
  await db.update(bucket).set({ isDefault: true }).where(eq(bucket.id, bucketId));
}

/**
 * The id of an account's first bucket: derived from its id, so concurrent
 * first visits agree on it, and hashed, since bucket ids appear in public
 * URLs (/b/{bucketId}) and must not reveal the account.
 */
export async function defaultBucketId(userId: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`default-bucket:${userId}`)),
  );
  const hex = [...digest.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export async function createBucket(
  userId: string,
  name: string,
): Promise<Bucket> {
  return insertBucket(userId, name, false);
}

export async function renameBucket(
  userId: string,
  bucketId: string,
  name: string,
): Promise<void> {
  await assertOwnsBucket(userId, bucketId);
  await db
    .update(bucket)
    .set({ name })
    .where(and(eq(bucket.id, bucketId), eq(bucket.userId, userId)));
}

/**
 * Drops the row and hands `active` to the oldest survivor if the deleted
 * bucket held it. DB only: the sweep is assets.ts's deleteTenant.
 */
export async function deleteBucket(
  userId: string,
  bucketId: string,
): Promise<void> {
  await db
    .delete(bucket)
    .where(and(eq(bucket.id, bucketId), eq(bucket.userId, userId)));
  const remaining = await listBuckets(userId);
  if (!remaining.some((b) => b.active)) {
    await selectBucket(userId, remaining[0].id);
  }
}

/** Every bucket row of an account (account deletion; the sweep comes first). */
export async function deleteAccountBuckets(userId: string): Promise<void> {
  await db.delete(bucket).where(eq(bucket.userId, userId));
}

/** The bucket the account is currently viewing - falls back to the oldest bucket if none is marked active. */
export async function getActiveBucketId(userId: string): Promise<string> {
  const buckets = await listBuckets(userId);
  return (buckets.find((b) => b.active) ?? buckets[0]).id;
}

/** Resolves the account that owns a bucket, given only the bucket id - used by the public CDN route, which has no session to scope by. */
export async function getBucketOwner(bucketId: string): Promise<string | null> {
  const [row] = await db
    .select({ userId: bucket.userId })
    .from(bucket)
    .where(eq(bucket.id, bucketId));
  return row?.userId ?? null;
}

export async function selectBucket(
  userId: string,
  bucketId: string,
): Promise<void> {
  await assertOwnsBucket(userId, bucketId);
  await db
    .update(bucket)
    .set({ active: false })
    .where(eq(bucket.userId, userId));
  await db.update(bucket).set({ active: true }).where(eq(bucket.id, bucketId));
}

type BucketStorageStats = {
  storage: { size: number; fileCount: number };
  cache: { size: number; fileCount: number };
  updatedAt?: string;
};

/** Last-computed footprint for one bucket - cheap read, see the schema comment for why this isn't live-computed. */
export async function getStorageStats(
  bucketId: string,
): Promise<BucketStorageStats> {
  const [row] = await db
    .select({
      storageBytes: bucket.storageBytes,
      storageFileCount: bucket.storageFileCount,
      cacheBytes: bucket.cacheBytes,
      cacheFileCount: bucket.cacheFileCount,
      statsUpdatedAt: bucket.statsUpdatedAt,
    })
    .from(bucket)
    .where(eq(bucket.id, bucketId));
  return {
    storage: {
      size: row?.storageBytes ?? 0,
      fileCount: row?.storageFileCount ?? 0,
    },
    cache: { size: row?.cacheBytes ?? 0, fileCount: row?.cacheFileCount ?? 0 },
    updatedAt: row?.statsUpdatedAt?.toISOString(),
  };
}

/**
 * Persists a freshly recomputed footprint, returning the new updatedAt.
 * Without `cache` (the admin panel's refresh, which has no cheap way to scan
 * it) the cache columns keep their last value.
 */
export async function setStorageStats(
  bucketId: string,
  stats: {
    storage: { size: number; fileCount: number };
    cache?: { size: number; fileCount: number };
  },
): Promise<string> {
  const updatedAt = new Date();
  await db
    .update(bucket)
    .set({
      storageBytes: stats.storage.size,
      storageFileCount: stats.storage.fileCount,
      ...(stats.cache && {
        cacheBytes: stats.cache.size,
        cacheFileCount: stats.cache.fileCount,
      }),
      statsUpdatedAt: updatedAt,
    })
    .where(eq(bucket.id, bucketId));
  return updatedAt.toISOString();
}

export async function clearCacheStats(bucketId: string): Promise<void> {
  await db
    .update(bucket)
    .set({ cacheBytes: 0, cacheFileCount: 0, statsUpdatedAt: new Date() })
    .where(eq(bucket.id, bucketId));
}
