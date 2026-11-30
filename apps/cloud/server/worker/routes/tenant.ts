// Who a media request acts for, and in which bucket.

import type { Context, Hono, Next } from "hono";
import type { CustomerData } from "../../shared/autumn.js";
import { tenantRootFor } from "../../shared/tenant.js";
import { activeBucketFor } from "../lib/account.js";
import { sealedConnection } from "../lib/external-bucket.js";
import { mediaBucketFor } from "../lib/external-media.js";
import { identify } from "../lib/identity.js";
import { meterFor } from "../lib/meter.js";
import type { MediaTenant } from "../media-ops.js";

type TenantVars = {
  tenantRoot: string;
  userId: string;
  bucketId: string;
  customerData: CustomerData;
  /** Set on first use by mediaOf. */
  media?: Promise<R2Bucket>;
};
export type AppEnv = { Bindings: Env; Variables: TenantVars };
export type App = Hono<AppEnv>;
export type Ctx = Context<AppEnv>;

/** Sets the tenant variables every media route reads. */
export function setTenant(
  c: Ctx,
  userId: string,
  bucketId: string,
  customerData: CustomerData,
): void {
  c.set("tenantRoot", tenantRootFor(userId, bucketId));
  c.set("bucketId", bucketId);
  c.set("userId", userId);
  c.set("customerData", customerData);
}

/**
 * Where this request's bucket keeps its originals: the R2 binding, or the
 * router to the customer's own bucket (lib/external-bucket.ts). Resolved once
 * per request.
 */
export function mediaOf(c: Ctx): Promise<R2Bucket> {
  let media = c.get("media");
  if (!media) {
    media = mediaBucketFor(c.env, c.get("userId"), c.get("bucketId"));
    c.set("media", media);
  }
  return media;
}

/** Whether the request's bucket keeps its originals in the customer's own storage. */
export const isExternal = async (c: Ctx) =>
  (await sealedConnection(c.env.BUCKET_OWNERS, c.get("bucketId"))) !== null;

/**
 * Meters a change in stored originals against the request's account. Not for
 * an external bucket: the customer pays their provider for that storage.
 */
export function meterStorage(c: Ctx, bytes: number): void {
  c.executionCtx.waitUntil(
    (async () => {
      if (await isExternal(c)) return;
      await meterFor(c.env.USAGE_METER, c.get("userId")).trackStorage(
        bytes,
        c.get("customerData"),
      );
    })(),
  );
}

/** The request's bucket, for media-ops.ts. */
export function tenantOf(c: Ctx): MediaTenant {
  return {
    accountId: c.get("userId"),
    bucketId: c.get("bucketId"),
    tenantRoot: c.get("tenantRoot"),
    media: () => mediaOf(c),
    meterStorage: (bytes) => meterStorage(c, bytes),
    defer: (promise) => c.executionCtx.waitUntil(promise),
  };
}

/**
 * Resolves the caller (lib/identity.ts) and picks the bucket the request
 * operates on. False = unauthenticated. tenantRoot always embeds the
 * account's id, so a key can never reach another account's storage even if
 * its metadata were tampered with.
 */
export async function applySessionTenant(c: Ctx): Promise<boolean> {
  const identity = await identify(c.req.raw);
  if (!identity) return false;
  // Any role may work with media, so no permission check: only which account.
  setTenant(c, identity.accountId, await activeBucketFor(identity), identity.customerData);
  return true;
}

export async function requireTenant(c: Ctx, next: Next) {
  if (!(await applySessionTenant(c)))
    return c.json({ error: "Unauthorized" }, 401);
  await next();
}
