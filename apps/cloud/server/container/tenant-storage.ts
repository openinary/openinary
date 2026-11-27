import dns from "node:dns";
import type { LookupFunction } from "node:net";
import { CloudStorage, createStorageClient, logger, serializeError } from "@openinary/core";
import { eq } from "drizzle-orm";
import { db } from "../shared/db/index.js";
import { bucket } from "../shared/db/schema/bucket.js";
import { openSecret } from "../shared/bucket-secrets.js";
import { isPublicAddress } from "../shared/external-endpoint.js";
import { parseTenantPath } from "../shared/tenant.js";

// The container's storage: our R2 bucket for everything, except the originals
// of external buckets, which it reads from the customer's own bucket with
// their keys. Every path it is handed starts "ugc/{userId}/{bucketId}/" (the
// Worker scopes them, worker/cdn/path.ts), which names the bucket. Derivatives
// are always written to and read from R2, so the Worker's cache finds them.
//
// Only reads are routed: the container never writes or deletes an original.

const TTL_MS = 60_000;

/**
 * Refuses to connect when a customer's endpoint resolves to an address of
 * ours (loopback, private, link-local...). The endpoint itself was checked
 * when saved; this covers a public name pointed inward later.
 */
const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    const list = addresses as dns.LookupAddress[];
    if (list.length === 0 || list.some((a) => !isPublicAddress(a.address))) {
      return callback(new Error(`${hostname} does not resolve to a public address`), "", 0);
    }
    if (options.all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

type External = { client: CloudStorage; at: number } | { client: null; at: number };
const clients = new Map<string, Promise<External>>();

async function load(bucketId: string): Promise<External> {
  const at = Date.now();
  const [row] = await db.select().from(bucket).where(eq(bucket.id, bucketId));
  if (!row || row.storage !== "external" || !row.secretEnc || !row.bucketName || !row.accessKeyId) {
    return { client: null, at };
  }
  const client = createStorageClient(
    {
      region: row.region ?? "auto",
      endpoint: row.endpoint ?? `https://s3.${row.region ?? "us-east-1"}.amazonaws.com`,
      bucketName: row.bucketName,
      accessKeyId: row.accessKeyId,
      secretAccessKey: await openSecret(row.secretEnc, row.id, process.env.BUCKET_SECRETS_KEY),
      // Core's prefix: "" is the bucket root, "folder" stores under folder/.
      prefix: (row.prefix ?? "").replace(/^\/+|\/+$/g, ""),
    },
    { lookup: publicOnlyLookup, connectionTimeout: 5_000, requestTimeout: 60_000 },
  );
  return { client, at };
}

/** The external bucket a path's original lives in, with the path inside it. */
async function externalFor(filePath: string): Promise<{ client: CloudStorage; path: string } | null> {
  const tenant = parseTenantPath(filePath);
  if (!tenant) return null;
  let entry = clients.get(tenant.bucketId);
  if (entry) {
    const resolved = await entry.catch(() => null);
    if (!resolved || Date.now() - resolved.at > TTL_MS) entry = undefined;
  }
  if (!entry) {
    entry = load(tenant.bucketId);
    clients.set(tenant.bucketId, entry);
    entry.catch((error) => {
      clients.delete(tenant.bucketId);
      logger.error({ bucketId: tenant.bucketId, error: serializeError(error) }, "External bucket unavailable");
    });
  }
  const { client } = await entry;
  return client ? { client, path: tenant.path } : null;
}

export class TenantStorage extends CloudStorage {
  override async existsOriginal(filePath: string): Promise<boolean> {
    const ext = await externalFor(filePath);
    return ext ? ext.client.existsOriginal(ext.path) : super.existsOriginal(filePath);
  }

  override async downloadOriginal(filePath: string): Promise<Buffer> {
    const ext = await externalFor(filePath);
    return ext ? ext.client.downloadOriginal(ext.path) : super.downloadOriginal(filePath);
  }

  override async downloadOriginalStream(filePath: string) {
    const ext = await externalFor(filePath);
    return ext ? ext.client.downloadOriginalStream(ext.path) : super.downloadOriginalStream(filePath);
  }

  override async getOriginalMetadata(filePath: string) {
    const ext = await externalFor(filePath);
    return ext ? ext.client.getOriginalMetadata(ext.path) : super.getOriginalMetadata(filePath);
  }
}
