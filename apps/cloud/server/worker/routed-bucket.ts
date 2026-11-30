// One tenant's storage when its bucket is external: its originals go to the
// customer's bucket (s3-bucket.ts), everything else (derivatives in cache/,
// other tenants) stays on our R2 binding. With it, every route keeps calling
// r2-storage.ts unchanged.
//
// Keys are translated at the edge: our "public/ugc/{userId}/{bucketId}/a.jpg"
// is "{prefix}a.jpg" in the customer's bucket, so their layout holds only
// their files, under the folder they picked.

import { DEFAULT_MEDIA_PREFIX, isReservedMediaPath } from "@openinary/core/url";
import type { ExternalConnection } from "../shared/external-connection.js";
import { TENANTS_ROOT } from "../shared/tenant.js";
import { S3Bucket } from "./s3-bucket.js";

/**
 * One tenant's view of storage: keys under `public/{tenantRoot}/` live in the
 * customer's bucket (under their prefix), every other key stays on R2.
 * Typed as R2Bucket so r2-storage.ts and the routes take it unchanged; only
 * the methods above exist on the external side.
 */
export function routedBucket(r2: R2Bucket, tenantRoot: string, conn: ExternalConnection): R2Bucket {
  const s3 = new S3Bucket(conn);
  const ours = `${DEFAULT_MEDIA_PREFIX}/${tenantRoot}/`;
  const theirs = (key: string) => key.startsWith(ours);
  const toRemote = (key: string) => conn.prefix + key.slice(ours.length);
  const fromRemote = (key: string) => ours + key.slice(conn.prefix.length);
  const mapObject = <T extends { key: string } | null>(o: T): T =>
    o ? ({ ...o, key: fromRemote(o.key) } as T) : o;
  // A bucket used at its root may also be a self-hosted instance's, which
  // keeps derivatives in cache/ and its own files in .openinary/ there. Same
  // rule as core (isReservedMediaPath): those are never media, so they are
  // left out of listings and can be neither read nor written through here.
  const reserved = (key: string) => isReservedMediaPath(conn.prefix, key.slice(ours.length));
  const reservedRemote = (remoteKey: string) =>
    isReservedMediaPath(conn.prefix, remoteKey.slice(conn.prefix.length));

  const routed = {
    head: async (key: string) => {
      if (!theirs(key)) return r2.head(key);
      return reserved(key) ? null : mapObject(await s3.head(toRemote(key)));
    },
    get: async (key: string, options?: R2GetOptions) => {
      if (!theirs(key)) return r2.get(key, options);
      if (reserved(key)) return null;
      const object = await s3.get(toRemote(key), options);
      // Keep the instance: the copy detection keys on its body.
      if (object) object.key = key;
      return object;
    },
    put: async (key: string, value: never, options?: R2PutOptions) => {
      if (!theirs(key)) return r2.put(key, value, options);
      if (reserved(key)) {
        throw new Error("cache/ and .openinary/ are reserved at the root of a connected bucket");
      }
      return s3.put(toRemote(key), value, options as never);
    },
    delete: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      // Never anything reserved, even when a caller asks.
      const remote = list.filter((k) => theirs(k) && !reserved(k));
      const local = list.filter((k) => !theirs(k));
      if (remote.length) await s3.delete(remote.map(toRemote));
      if (local.length) await r2.delete(local);
    },
    list: async (options?: R2ListOptions) => {
      const prefix = options?.prefix ?? "";
      // A listing reaching into this tenant's originals (or narrower).
      if (!prefix.startsWith(ours) && !(ours.startsWith(prefix) && prefix.startsWith(`${DEFAULT_MEDIA_PREFIX}/${TENANTS_ROOT}/`))) {
        return r2.list(options);
      }
      if (!prefix.startsWith(ours)) {
        throw new Error("A listing wider than one tenant cannot include an external bucket");
      }
      const page = await s3.list({ ...options, prefix: toRemote(prefix) });
      return {
        ...page,
        objects: page.objects.filter((o) => !reservedRemote(o.key)).map(mapObject),
        delimitedPrefixes: page.delimitedPrefixes.filter((p) => !reservedRemote(p)).map(fromRemote),
      };
    },
  };
  return routed as unknown as R2Bucket;
}
