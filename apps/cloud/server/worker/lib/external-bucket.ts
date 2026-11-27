import { eq } from "drizzle-orm";
import { db } from "../../shared/db/index.js";
import { bucket } from "../../shared/db/schema/bucket.js";
import { openSecret, sealSecret } from "../../shared/bucket-secrets.js";
import { type ExternalConnection, S3Bucket } from "../s3-bucket.js";

// External buckets: their connection, resolved per isolate for a minute (the
// CDN asks on every cache miss, and a credential change or a disconnect must
// not wait longer than that), and connecting one. Free of Worker globals, as
// the routers import it; lib/external-media.ts hands routes their storage.

const TTL_MS = 60_000;
const resolved = new Map<string, { at: number; conn: Promise<ExternalConnection | null> }>();

/** "folder" -> "folder/", "" -> "" (the bucket root). */
export const normalizePrefix = (prefix: string | null | undefined) =>
  prefix ? `${prefix.replace(/^\/+|\/+$/g, "")}/` : "";

/** AWS has no endpoint stored (the SDK default): its regional one. */
export const endpointOf = (row: { endpoint: string | null; region: string | null }) =>
  row.endpoint ?? `https://s3.${row.region ?? "us-east-1"}.amazonaws.com`;

async function loadConnection(bucketId: string): Promise<ExternalConnection | null> {
  const [row] = await db.select().from(bucket).where(eq(bucket.id, bucketId));
  if (!row || row.storage !== "external" || !row.secretEnc || !row.bucketName || !row.accessKeyId) {
    return null;
  }
  return {
    endpoint: endpointOf(row),
    region: row.region ?? "auto",
    bucketName: row.bucketName,
    prefix: normalizePrefix(row.prefix),
    accessKeyId: row.accessKeyId,
    secretAccessKey: await openSecret(row.secretEnc, row.id, process.env.BUCKET_SECRETS_KEY),
  };
}

/** Null for a managed bucket. Rejects when the bucket's secret can't be opened. */
export function externalConnection(bucketId: string): Promise<ExternalConnection | null> {
  const hit = resolved.get(bucketId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.conn;
  const conn = loadConnection(bucketId);
  resolved.set(bucketId, { at: Date.now(), conn });
  // A failure is not remembered: the next request tries again.
  conn.catch(() => resolved.delete(bucketId));
  return conn;
}

/** Forget a bucket's connection in this isolate, after it changed here. */
export const forgetConnection = (bucketId: string) => resolved.delete(bucketId);

/** What connecting (or reconnecting) an external bucket takes, already validated. */
export type ExternalInput = {
  name: string;
  provider: string;
  /** Null for AWS: its regional endpoint. */
  endpoint: string | null;
  region: string;
  bucketName: string;
  prefix: string;
  accessKeyId: string;
  secretAccessKey: string;
};

/**
 * Writes, lists and deletes a probe object with these credentials, through
 * the same client the Worker serves with. Throws the provider's answer.
 */
export async function probeConnection(input: ExternalInput): Promise<void> {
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

/** The bucket columns for a connection, its secret sealed to this bucket id. */
export async function connectionColumns(bucketId: string, input: ExternalInput) {
  return {
    storage: "external",
    provider: input.provider,
    endpoint: input.endpoint,
    region: input.region,
    bucketName: input.bucketName,
    prefix: input.prefix,
    accessKeyId: input.accessKeyId,
    secretEnc: await sealSecret(input.secretAccessKey, bucketId, process.env.BUCKET_SECRETS_KEY),
  };
}
