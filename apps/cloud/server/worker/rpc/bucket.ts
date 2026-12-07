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
  setDefaultBucket,
  updateExternalBucket,
} from "../lib/bucket.js";
import {
  createEnvironment,
  deleteEnvironment,
  listEnvironments,
  setBucketEnvironment,
  updateEnvironment,
} from "../lib/environment.js";
import { recordEvent, userActor } from "../lib/events.js";
import { probeConnection, publishConnection } from "../lib/external-bucket.js";
import { ENVIRONMENT_COLORS } from "../../shared/db/schema/bucket.js";
import { accountProcedure, protectedProcedure } from "./orpc.js";

const bucketName = z.string().trim().min(1).max(60);
const environmentName = z.string().trim().min(1).max(24);
const environmentColor = z.enum(ENVIRONMENT_COLORS);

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
      await recordEvent(userId, {
        actor: userActor(context.session.user),
        action: "bucket.connect",
        target: bucket.name,
        bucketId: bucket.id,
      });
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
      const created = await createBucket(userId, input.name);
      await recordEvent(userId, {
        actor: userActor(context.session.user),
        action: "bucket.create",
        target: created.name,
        bucketId: created.id,
      });
      return created;
    }),

  rename: accountProcedure("bucket.manage")
    .input(z.object({ bucketId: z.string(), name: bucketName }))
    .handler(async ({ context, input }) => {
      await renameBucket(context.account.accountId, input.bucketId, input.name);
      return { success: true };
    }),

  /** The workspace's default bucket: where members land. */
  setDefault: accountProcedure("bucket.manage")
    .input(z.object({ bucketId: z.string() }))
    .handler(async ({ context, input }) => {
      await setDefaultBucket(context.account.accountId, input.bucketId);
      return { success: true };
    }),

  select: protectedProcedure
    .input(z.object({ bucketId: z.string() }))
    .handler(async ({ context, input }) => {
      await selectBucketFor(context.account, input.bucketId);
      return { success: true };
    }),

  /** The labels this account files its buckets under, oldest first. */
  environments: protectedProcedure.handler(({ context }) =>
    listEnvironments(context.account.accountId),
  ),

  createEnvironment: accountProcedure("bucket.manage")
    .input(z.object({ name: environmentName, color: environmentColor }))
    .handler(({ context, input }) => createEnvironment(context.account.accountId, input)),

  updateEnvironment: accountProcedure("bucket.manage")
    .input(
      z.object({
        environmentId: z.string(),
        name: environmentName.optional(),
        color: environmentColor.optional(),
      }),
    )
    .handler(async ({ context, input: { environmentId, ...input } }) => {
      await updateEnvironment(context.account.accountId, environmentId, input);
      return { success: true };
    }),

  deleteEnvironment: accountProcedure("bucket.manage")
    .input(z.object({ environmentId: z.string() }))
    .handler(async ({ context, input }) => {
      await deleteEnvironment(context.account.accountId, input.environmentId);
      return { success: true };
    }),

  /** Files a bucket under an environment, or under none (null). */
  setEnvironment: accountProcedure("bucket.manage")
    .input(z.object({ bucketId: z.string(), environmentId: z.string().nullable() }))
    .handler(async ({ context, input }) => {
      await setBucketEnvironment(context.account.accountId, input.bucketId, input.environmentId);
      return { success: true };
    }),

  // No `delete` here: apps/cloud/web calls DELETE /buckets/:bucketId
  // (routes/buckets.ts). The sweep itself is lib/teardown.ts.
};
