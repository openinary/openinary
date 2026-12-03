// Who a media request acts for, and in which bucket.

import type { Context, Hono, Next } from "hono";
import type { CustomerData } from "../../shared/autumn.js";
import { can, isWriteMethod, type Role } from "../../shared/permissions.js";
import { tenantRootFor } from "../../shared/tenant.js";
import { activeBucketFor } from "../lib/account.js";
import { sealedConnection } from "../lib/external-bucket.js";
import { mediaBucketFor } from "../lib/external-media.js";
import { actorOfRequest, type EventAction, recordEvent } from "../lib/events.js";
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
  /** The caller's role, from applySessionTenant (unset for presigned uploads). */
  role?: Role;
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
    event: (action, target) => recordRequestEvent(c, action, target),
  };
}

/** The activity feed's line for this request's change, written past the response. */
export function recordRequestEvent(c: Ctx, action: EventAction, target: string, count?: number): void {
  const accountId = c.get("userId");
  const bucketId = c.get("bucketId");
  c.executionCtx.waitUntil(
    actorOfRequest(c.req.raw).then((actor) =>
      recordEvent(accountId, { actor, action, target, count, bucketId }),
    ),
  );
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
  setTenant(c, identity.accountId, await activeBucketFor(identity), identity.customerData);
  c.set("role", identity.role);
  return true;
}

/**
 * A viewer's write, refused: viewers browse and copy links, nothing else.
 * Undefined when the request may go on. Call after applySessionTenant.
 */
export function refuseReadOnly(c: Ctx): Response | undefined {
  const role = c.get("role");
  if (role && isWriteMethod(c.req.method) && !can(role, "media.write"))
    return c.json(
      { error: "Forbidden", message: "Your role can only browse files and copy links." },
      403,
    );
}

export async function requireTenant(c: Ctx, next: Next) {
  if (!(await applySessionTenant(c)))
    return c.json({ error: "Unauthorized" }, 401);
  const refused = refuseReadOnly(c);
  if (refused) return refused;
  await next();
}
