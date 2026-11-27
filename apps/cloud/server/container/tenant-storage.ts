import { AsyncLocalStorage } from "node:async_hooks";
import dns from "node:dns";
import type { LookupFunction } from "node:net";
import { CloudStorage, createStorageClient, logger, serializeError } from "@openinary/core";
import { eq } from "drizzle-orm";
import { db } from "../shared/db/index.js";
import { bucket } from "../shared/db/schema/bucket.js";
import { isPublicAddress } from "../shared/external-endpoint.js";
import {
  endpointOf,
  normalizePrefix,
  openConnection,
  type SealedConnection,
} from "../shared/external-connection.js";
import { parseTenantPath } from "../shared/tenant.js";

// The container's storage: our R2 bucket for everything, except the originals
// of external buckets, which it reads from the customer's own bucket with
// their keys. Every path it is handed starts "ugc/{userId}/{bucketId}/" (the
// Worker scopes them, worker/cdn/path.ts), which names the bucket. Derivatives
// are always written to and read from R2, so the Worker's cache finds them.
//
// Only reads are routed: the container never writes or deletes an original.
// It never looks a bucket up on a request's path: the Worker sends an external
// bucket's sealed connection with the request (container/index.ts).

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

/**
 * The connection the Worker sent with the current request (CONNECTION_HEADER),
 * null for a managed bucket's request. Undefined outside a request: a video
 * job running after the request that queued it.
 */
export const requestConnection = new AsyncLocalStorage<SealedConnection | null>();

type Client = { key: string; client: Promise<CloudStorage> };
// The last connection seen per bucket, for work done after its request.
const clients = new Map<string, Client>();

async function build(sealed: SealedConnection): Promise<CloudStorage> {
  const conn = await openConnection(sealed, process.env.BETTER_AUTH_SECRET);
  const client = createStorageClient(
    {
      region: conn.region,
      endpoint: conn.endpoint,
      bucketName: conn.bucketName,
      accessKeyId: conn.accessKeyId,
      secretAccessKey: conn.secretAccessKey,
      // Core's prefix: "" is the bucket root, "folder" stores under folder/.
      prefix: conn.prefix.replace(/\/+$/, ""),
    },
    { lookup: publicOnlyLookup, connectionTimeout: 5_000, requestTimeout: 60_000 },
  );
  if (!client) throw new Error("Incomplete bucket connection");
  return client;
}

function clientFor(sealed: SealedConnection): Promise<CloudStorage> {
  const key = JSON.stringify(sealed);
  const cached = clients.get(sealed.bucketId);
  if (cached?.key === key) return cached.client;
  const client = build(sealed);
  clients.set(sealed.bucketId, { key, client });
  client.catch((error) => {
    clients.delete(sealed.bucketId);
    logger.error({ bucketId: sealed.bucketId, error: serializeError(error) }, "External bucket unavailable");
  });
  return client;
}

/**
 * Last resort, outside any request and with nothing remembered (the
 * container restarted with a video job of this bucket still queued): the
 * database. Never on a request's path.
 */
async function fromDatabase(bucketId: string): Promise<SealedConnection | null> {
  const [row] = await db.select().from(bucket).where(eq(bucket.id, bucketId));
  if (!row || row.storage !== "external" || !row.secretEnc || !row.bucketName || !row.accessKeyId) {
    return null;
  }
  return {
    bucketId: row.id,
    endpoint: endpointOf(row),
    region: row.region ?? "auto",
    bucketName: row.bucketName,
    prefix: normalizePrefix(row.prefix),
    accessKeyId: row.accessKeyId,
    secretEnc: row.secretEnc,
  };
}

/** The external bucket a path's original lives in, with the path inside it. */
async function externalFor(filePath: string): Promise<{ client: CloudStorage; path: string } | null> {
  const tenant = parseTenantPath(filePath);
  if (!tenant) return null;
  const inRequest = requestConnection.getStore();
  let sealed: SealedConnection | null;
  if (inRequest !== undefined) {
    // The Worker's word: no header means a managed bucket.
    sealed = inRequest?.bucketId === tenant.bucketId ? inRequest : null;
  } else {
    const known = clients.get(tenant.bucketId);
    if (known) return { client: await known.client, path: tenant.path };
    sealed = await fromDatabase(tenant.bucketId);
  }
  return sealed ? { client: await clientFor(sealed), path: tenant.path } : null;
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
