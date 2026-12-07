import type { BucketConnection } from "@openinary/core/external-bucket";
import { sealSecret } from "../../shared/bucket-secrets.js";
import { AUTH_SECRET } from "../config.js";
import {
  endpointOf,
  type ExternalConnection,
  normalizePrefix,
  openConnection,
  parseSealedConnection,
  type SealedConnection,
} from "../../shared/external-connection.js";
import type { OwnerKv } from "../owner-cache.js";
import { S3Bucket } from "../s3-bucket.js";

// External buckets: where their connection is kept for serving, and
// connecting one. Free of Worker globals, as the routers import it;
// lib/external-media.ts hands routes their storage.
//
// Postgres holds every bucket (the dashboard lists them from there), but the
// paths that serve media never ask it: an external bucket's sealed
// connection is also written to the BUCKET_OWNERS KV under "storage:{id}" when
// it is connected, and removed when it is disconnected. No key means a
// managed bucket. On top, each isolate remembers answers: "managed" for good
// (a bucket never changes kind: connecting creates a new one), an external
// connection for a minute (keys can be replaced).

const TTL_MS = 60_000;
const storageKey = (bucketId: string) => `storage:${bucketId}`;
// Values only, never a promise still pending: the Workers runtime ties a
// promise to the request that created it, so a request cancelled mid-read
// (a browser navigating away) left every request sharing its promise on a
// 500 ("created by a request that has since ended"). Two concurrent misses
// now each read the KV, which is cheap.
const resolved = new Map<string, { at: number | null; sealed: SealedConnection | null }>();

/** The bucket's sealed connection, or null for a managed bucket. */
export async function sealedConnection(kv: OwnerKv, bucketId: string): Promise<SealedConnection | null> {
  const hit = resolved.get(bucketId);
  if (hit && (hit.at === null || Date.now() - hit.at < TTL_MS)) return hit.sealed;
  const sealed = parseSealedConnection(await kv.get(storageKey(bucketId)));
  resolved.set(bucketId, { at: sealed === null ? null : Date.now(), sealed });
  return sealed;
}

/** Opened, ready to build a client from; null for a managed bucket. */
export async function externalConnection(kv: OwnerKv, bucketId: string): Promise<ExternalConnection | null> {
  const sealed = await sealedConnection(kv, bucketId);
  return sealed ? openConnection(sealed, AUTH_SECRET) : null;
}

/** Makes a bucket's connection the one served (connect, reconnect). */
export async function publishConnection(kv: OwnerKv, sealed: SealedConnection): Promise<void> {
  await kv.put(storageKey(sealed.bucketId), JSON.stringify(sealed));
  resolved.delete(sealed.bucketId);
}

/** Stops serving a bucket from its connection (disconnect). */
export async function unpublishConnection(kv: OwnerKv, bucketId: string): Promise<void> {
  await kv.delete(storageKey(bucketId));
  resolved.delete(bucketId);
}

/**
 * Writes, lists and deletes a probe object with these credentials, through
 * the same client the Worker serves with. Throws the provider's answer.
 */
export async function probeConnection(input: BucketConnection): Promise<void> {
  const s3 = new S3Bucket({
    endpoint: endpointOf(input),
    region: input.region,
    bucketName: input.bucketName,
    prefix: normalizePrefix(input.prefix),
    accessKeyId: input.accessKeyId,
    secretAccessKey: input.secretAccessKey,
  });
  const key = `${normalizePrefix(input.prefix)}.openinary-check`;
  await s3.put(key, "ok", { httpMetadata: { contentType: "text/plain" } });
  await s3.list({ prefix: normalizePrefix(input.prefix), limit: 1 });
  await s3.delete(key);
}

/**
 * The bucket columns for a connection, and the sealed connection to publish,
 * the secret sealed once to this bucket id for both.
 */
export async function sealConnection(bucketId: string, input: BucketConnection) {
  const secretEnc = await sealSecret(input.secretAccessKey, bucketId, AUTH_SECRET);
  const columns = {
    storage: "external",
    provider: input.provider,
    endpoint: input.endpoint,
    region: input.region,
    bucketName: input.bucketName,
    prefix: input.prefix,
    accessKeyId: input.accessKeyId,
    secretEnc,
  };
  const sealed: SealedConnection = {
    bucketId,
    endpoint: endpointOf(input),
    region: input.region,
    bucketName: input.bucketName,
    prefix: normalizePrefix(input.prefix),
    accessKeyId: input.accessKeyId,
    secretEnc,
  };
  return { columns, sealed };
}
