// Destroying a bucket, or a whole account, in every system that holds a piece
// of it. One module so the two paths can't drift apart again: account
// deletion used to skip unpublishConnection and leave external buckets'
// sealed secrets in BUCKET_OWNERS for good.
//
// R2 before Postgres: nothing but a `bucket` row maps a tenant root back to an
// account, so dropping the rows first would orphan every object, while a
// half-finished sweep leaves something that can just be deleted again.

import { accountRootFor, tenantRootFor } from "../../shared/tenant.js";
import { deleteTenant } from "../assets.js";
import type { Bindings } from "../bindings.js";
import { deleteDurationsUnder } from "../media-duration.js";
import { forgetBuckets } from "../owner-cache.js";
import { deleteVideoJobsUnder } from "../video-jobs.js";
import { deleteBucketKeys } from "./api-keys.js";
import { deletePerson, findPersonByEmail } from "./attio.js";
import { deleteCustomer } from "./billing.js";
import { deleteAccountBuckets, deleteBucket, listBuckets } from "./bucket.js";
import { deleteAccountEnvironments } from "./environment.js";
import { unpublishConnection } from "./external-bucket.js";
import { forgetContact } from "./loops.js";
import { meterFor } from "./meter.js";

type TeardownEnv = Pick<Bindings, "MEDIA_BUCKET" | "BUCKET_OWNERS" | "USAGE_METER">;

/** Where a person's avatar and their workspace's logo live (routes/account.ts). */
export const accountImagesRootFor = (userId: string) => `account-images/${userId}/`;

/** Every object under one prefix, a page at a time. */
async function deletePrefix(bucket: TeardownEnv["MEDIA_BUCKET"], prefix: string): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, cursor });
    if (page.objects.length) await bucket.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

/**
 * One bucket and everything under it. Returns the bytes of originals freed,
 * for the caller to credit back. The R2 binding itself, never the bucket's
 * routed storage: an external bucket's originals are the customer's and stay
 * where they are; only our copies go, which is what disconnecting one means.
 */
export async function deleteBucketEverywhere(
  env: TeardownEnv,
  accountId: string,
  bucketId: string,
): Promise<number> {
  const bytes = await deleteTenant(env.MEDIA_BUCKET, tenantRootFor(accountId, bucketId));
  await unpublishConnection(env.BUCKET_OWNERS, bucketId);
  // Keys pinned to this bucket would otherwise keep authenticating while
  // writing into a prefix nothing can read back.
  await deleteBucketKeys(accountId, bucketId);
  await deleteBucket(accountId, bucketId);
  // The meter first, so its next flush can't write the bucket back into the
  // owner cache right after it was dropped.
  await meterFor(env.USAGE_METER, accountId).forgetBucket(bucketId);
  await forgetBuckets(env.BUCKET_OWNERS, [bucketId]);
  return bytes;
}

/**
 * Erases an account (its avatar and logo included) from R2, Postgres, the KV owner cache, its UsageMeter,
 * Autumn (and Stripe), Attio and Loops. The `user` row is left to the caller,
 * which removes it through better-auth (sessions, keys and memberships go with
 * it through their foreign keys) once this has returned.
 */
export async function deleteAccountEverywhere(
  env: TeardownEnv,
  userId: string,
  email: string,
): Promise<void> {
  const buckets = await listBuckets(userId);
  for (const { id } of buckets) {
    await deleteTenant(env.MEDIA_BUCKET, tenantRootFor(userId, id));
    await unpublishConnection(env.BUCKET_OWNERS, id);
  }
  await deletePrefix(env.MEDIA_BUCKET, accountImagesRootFor(userId));
  // Rows of buckets that no longer exist, if any were left behind.
  await deleteDurationsUnder(accountRootFor(userId));
  await deleteVideoJobsUnder(accountRootFor(userId));

  await meterFor(env.USAGE_METER, userId).wipe();
  await forgetBuckets(
    env.BUCKET_OWNERS,
    buckets.map(({ id }) => id),
  );
  await deleteAccountBuckets(userId);
  await deleteAccountEnvironments(userId);

  // Third parties last: each logs and continues, so a CRM outage can't leave
  // the account half-deleted in our own systems.
  await deleteCustomer(userId).catch((error) =>
    console.error("%s", `Failed to delete Autumn customer ${userId}`, error),
  );
  const person = await findPersonByEmail(email).catch((error) => {
    console.error("%s", `Failed to look up Attio record for ${userId}`, error);
    return null;
  });
  if (person)
    await deletePerson(person.recordId).catch((error) =>
      console.error("%s", `Failed to delete Attio record for ${userId}`, error),
    );
  // Deleting the contact is also what pulls them out of any lifecycle
  // sequence they are part-way through.
  await forgetContact(userId);
}
