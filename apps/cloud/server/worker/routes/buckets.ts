// DELETE /buckets/:bucketId, the one piece of bucket CRUD still on REST
// (apps/cloud/web calls it by URL). The teardown itself is lib/teardown.ts.

import { can, resolveAccount } from "../lib/account.js";
import { auth } from "../lib/auth.js";
import { listBuckets } from "../lib/bucket.js";
import { meterFor } from "../lib/meter.js";
import { deleteBucketEverywhere } from "../lib/teardown.js";
import type { App } from "./tenant.js";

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
    const account = await resolveAccount(session);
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
      meterFor(c.env.USAGE_METER, userId).trackStorage(
        -bytes,
        account.memberId
          ? {}
          : { name: session.user.name, email: session.user.email },
      ),
    );
    return c.body(null, 204);
  });
}
