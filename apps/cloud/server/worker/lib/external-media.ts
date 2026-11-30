// The storage a bucket's routes and the CDN go through: the R2 binding for a
// managed bucket, the router to the customer's bucket for an external one.

import { parseTenantPath, tenantRootFor } from "../../shared/tenant.js";
import { routedBucket } from "../routed-bucket.js";
import { externalConnection, sealedConnection } from "./external-bucket.js";

/**
 * The storage a bucket's routes and CDN read and write through: the R2
 * binding, or the router for an external bucket.
 */
export async function mediaBucketFor(env: Env, userId: string, bucketId: string): Promise<R2Bucket> {
  const conn = await externalConnection(env.BUCKET_OWNERS, bucketId);
  return conn ? routedBucket(env.MEDIA_BUCKET, tenantRootFor(userId, bucketId), conn) : env.MEDIA_BUCKET;
}

/** The same, from a tenant root ("ugc/{userId}/{bucketId}"). */
export function mediaForRoot(env: Env, tenantRoot: string): Promise<R2Bucket> {
  const tenant = parseTenantPath(`${tenantRoot}/`);
  if (!tenant) throw new Error(`Not a tenant root: ${tenantRoot}`);
  return mediaBucketFor(env, tenant.userId, tenant.bucketId);
}

/** The sealed connection to hand the container, null for a managed bucket. */
export function sealedForRoot(env: Env, tenantRoot: string) {
  const tenant = parseTenantPath(`${tenantRoot}/`);
  if (!tenant) throw new Error(`Not a tenant root: ${tenantRoot}`);
  return sealedConnection(env.BUCKET_OWNERS, tenant.bucketId);
}
