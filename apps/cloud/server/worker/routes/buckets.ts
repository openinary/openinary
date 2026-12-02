// DELETE /buckets/:bucketId, and a bucket's stats and cache: the bucket CRUD
// still on REST (apps/cloud/web calls it by URL), because it needs the real R2
// binding the oRPC routers don't type. The teardown itself is lib/teardown.ts.

import { can } from "../../shared/permissions.js";
import { auth } from "../lib/auth.js";
import { identityOfSession } from "../lib/identity.js";
import { clearCacheStats, listBuckets, setStorageStats } from "../lib/bucket.js";
import { mediaBucketFor } from "../lib/external-media.js";
import { meterFor } from "../lib/meter.js";
import { deleteBucketEverywhere } from "../lib/teardown.js";
import * as r2 from "../r2-storage.js";
import { tenantRootFor } from "../../shared/tenant.js";
import type { App, Ctx } from "./tenant.js";

/**
 * The signed-in account and one of its buckets, from the path. Any role may
 * measure or clear a cache, as on /storage for the active bucket.
 */
async function ownBucket(c: Ctx) {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session?.user) return c.json({ error: "Unauthorized" }, 401);
  const { accountId } = await identityOfSession(session);
  const bucketId = c.req.param("bucketId") ?? "";
  if (!(await listBuckets(accountId)).some((b) => b.id === bucketId))
    return c.json({ error: "Not found", message: "Bucket not found" }, 404);
  return { accountId, bucketId, root: tenantRootFor(accountId, bucketId) };
}

export function bucketRoutes(app: App): void {
  /**
   * Destroys one bucket and everything under it. Deliberately outside
   * "/storage/*" so it never picks up requireTenant: that middleware also
   * accepts API keys, and a media key must never be able to delete a bucket.
   * It also resolves the *active* bucket, while the target here comes from
   * the path.
   */
  app.delete("/buckets/:bucketId", async (c) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session?.user) return c.json({ error: "Unauthorized" }, 401);
    const account = await identityOfSession(session);
    if (!can(account.role, "bucket.manage"))
      return c.json({ error: "Forbidden" }, 403);
    const userId = account.accountId;
    const bucketId = c.req.param("bucketId");

    const buckets = await listBuckets(userId);
    if (!buckets.some((b) => b.id === bucketId))
      return c.json({ error: "Not found", message: "Bucket not found" }, 404);
    if (buckets.length === 1)
      return c.json(
        { error: "Bad request", message: "You can't delete your only bucket" },
        400,
      );

    const bytes = await deleteBucketEverywhere(c.env, userId, bucketId);
    c.executionCtx.waitUntil(
      meterFor(c.env.USAGE_METER, userId).trackStorage(-bytes, account.customerData),
    );
    return c.body(null, 204);
  });

  /** POST /storage/stats/recalculate, for any of the account's buckets. */
  app.post("/buckets/:bucketId/stats/recalculate", async (c) => {
    const own = await ownBucket(c);
    if (own instanceof Response) return own;
    const media = await mediaBucketFor(c.env, own.accountId, own.bucketId);
    const stats = {
      storage: r2.footprint(await r2.listOriginals(media, own.root)),
      cache: r2.footprint(await r2.listCacheForTenant(media, own.root)),
    };
    return c.json({ ...stats, updatedAt: await setStorageStats(own.bucketId, stats) });
  });

  /** POST /storage/cache/clear, for any of the account's buckets. */
  app.post("/buckets/:bucketId/cache/clear", async (c) => {
    const own = await ownBucket(c);
    if (own instanceof Response) return own;
    const media = await mediaBucketFor(c.env, own.accountId, own.bucketId);
    await r2.deleteCacheForTenant(media, own.root);
    await clearCacheStats(own.bucketId);
    return c.body(null, 204);
  });
}
