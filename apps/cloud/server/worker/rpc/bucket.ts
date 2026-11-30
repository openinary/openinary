import { type BucketConnection, parseBucketConnection, STORAGE_PROVIDERS } from "@openinary/core/external-bucket";
import { ORPCError } from "@orpc/server";
import { z } from "zod";
import { getPlan } from "../lib/billing.js";
import { bucketsFor, selectBucketFor } from "../lib/account.js";
import {
  createBucket,
  createExternalBucket,
  listBuckets,
  renameBucket,
  updateExternalBucket,
} from "../lib/bucket.js";
import { probeConnection, publishConnection } from "../lib/external-bucket.js";
import { accountProcedure, protectedProcedure } from "./orpc.js";

const bucketName = z.string().trim().min(1).max(60);

// Wire types only: the rules are core's, applied in externalInput.
const connection = z.object({
  name: bucketName,
  provider: z.enum(STORAGE_PROVIDERS),
  endpoint: z.string().nullable(),
  region: z.string(),
  bucketName: z.string(),
  prefix: z.string(),
  accessKeyId: z.string(),
  secretAccessKey: z.string(),
});

/**
 * Validated input, or the reason it is refused. The endpoint can never point
 * at our infrastructure, and the secret key is used as given, never trimmed.
 */
function externalInput(input: z.infer<typeof connection>): BucketConnection {
  const parsed = parseBucketConnection(input, "public-https");
  if ("error" in parsed) throw new ORPCError("BAD_REQUEST", { message: parsed.error });
  return parsed;
}

/** The provider's own words ("AccessDenied", "NoSuchBucket"), shown in the form. */
async function probe(input: BucketConnection): Promise<void> {
  try {
    await probeConnection(input);
  } catch (error) {
    const reason = error instanceof Error ? error.message.slice(0, 300) : "";
    throw new ORPCError("BAD_REQUEST", {
      message: `Could not write to this bucket${reason ? ` (${reason})` : ""}`,
    });
  }
}

export const bucketRouter = {
  list: protectedProcedure.handler(({ context }) =>
    bucketsFor(context.account),
  ),

  /** Buckets allowed on the caller's plan, and how many are already in use. */
  quota: protectedProcedure.handler(async ({ context }) => {
    const { accountId } = context.account;
    const [used, plan] = await Promise.all([
      listBuckets(accountId).then((b) => b.length),
      getPlan(accountId, context.account.customerData),
    ]);
    // `external`: whether the plan lets buckets live in the customer's storage.
    return { used, limit: plan.buckets, external: plan.externalBuckets };
  }),

  /**
   * A bucket whose originals live in the customer's own S3-compatible
   * storage. Paid plans only; counts against the same bucket cap.
   */
  connect: accountProcedure("bucket.manage")
    .input(connection)
    .handler(async ({ context, input }) => {
      const userId = context.account.accountId;
      const [buckets, plan] = await Promise.all([
        listBuckets(userId),
        getPlan(userId, context.account.customerData),
      ]);
      if (!plan.externalBuckets) {
        throw new ORPCError("FORBIDDEN", {
          message: "Connecting your own bucket comes with pay as you go.",
        });
      }
      if (buckets.length >= plan.buckets) {
        throw new ORPCError("FORBIDDEN", {
          message: `Your plan includes ${plan.buckets} buckets.`,
        });
      }
      const external = externalInput(input);
      await probe(external);
      const { bucket, sealed } = await createExternalBucket(userId, external);
      // What the CDN and routes serve from: never Postgres (external-bucket.ts).
      await publishConnection(context.env.BUCKET_OWNERS, sealed);
      return bucket;
    }),

  /** New keys or location for an external bucket; both keys are required again. */
  reconnect: accountProcedure("bucket.manage")
    .input(connection.extend({ bucketId: z.string() }))
    .handler(async ({ context, input: { bucketId, ...input } }) => {
      const external = externalInput(input);
      await probe(external);
      const sealed = await updateExternalBucket(context.account.accountId, bucketId, external);
      await publishConnection(context.env.BUCKET_OWNERS, sealed);
      return { success: true };
    }),

  create: accountProcedure("bucket.manage")
    .input(z.object({ name: bucketName }))
    .handler(async ({ context, input }) => {
      const userId = context.account.accountId;
      const [buckets, { buckets: limit }] = await Promise.all([
        listBuckets(userId),
        getPlan(userId, context.account.customerData),
      ]);
      if (buckets.length >= limit) {
        throw new ORPCError("FORBIDDEN", {
          message: `Your plan includes ${limit} bucket${limit === 1 ? "" : "s"}. Upgrade to add more.`,
        });
      }
      return createBucket(userId, input.name);
    }),

  rename: accountProcedure("bucket.manage")
    .input(z.object({ bucketId: z.string(), name: bucketName }))
    .handler(async ({ context, input }) => {
      await renameBucket(context.account.accountId, input.bucketId, input.name);
      return { success: true };
    }),

  select: protectedProcedure
    .input(z.object({ bucketId: z.string() }))
    .handler(async ({ context, input }) => {
      await selectBucketFor(context.account, input.bucketId);
      return { success: true };
    }),

  // No `delete` here: apps/cloud/web calls DELETE /buckets/:bucketId
  // (routes/buckets.ts). The sweep itself is lib/teardown.ts.
};
