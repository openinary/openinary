import { ORPCError } from "@orpc/server";
import { z } from "zod";
import { getBucketLimit, getPlan } from "../lib/billing.js";
import { bucketsFor, selectBucketFor } from "../lib/account.js";
import {
  createBucket,
  createExternalBucket,
  listBuckets,
  renameBucket,
  updateExternalBucket,
} from "../lib/bucket.js";
import { type ExternalInput, probeConnection, publishConnection } from "../lib/external-bucket.js";
import { checkEndpoint } from "../../shared/external-endpoint.js";
import { accountProcedure, protectedProcedure } from "./orpc.js";
import { customerDataOf } from "./customer.js";

const bucketName = z.string().trim().min(1).max(60);

const PROVIDERS = ["aws", "r2", "b2", "hetzner", "digitalocean", "wasabi", "other"] as const;

// The customer's own bucket. Every field is checked here, before anything is
// sent to the provider: the endpoint can never point at our infrastructure
// (checkEndpoint), and the secret key is used as given, never trimmed.
const connection = z.object({
  name: bucketName,
  provider: z.enum(PROVIDERS),
  endpoint: z.string().trim().max(200).nullable(),
  region: z.string().trim().regex(/^[a-z0-9-]{1,64}$/, "Invalid region"),
  bucketName: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{1,62}$/, "Invalid bucket name"),
  prefix: z
    .string()
    .trim()
    .max(200)
    .transform((p) => p.replace(/^\/+|\/+$/g, ""))
    .refine((p) => /^[A-Za-z0-9._\-/]*$/.test(p) && !p.split("/").includes(".."), "Invalid folder"),
  accessKeyId: z.string().trim().regex(/^[\x21-\x7e]{1,256}$/, "Invalid access key"),
  secretAccessKey: z.string().min(1).max(256),
});

/** Validated input with its endpoint checked, or the reason it is refused. */
function externalInput(input: z.infer<typeof connection>): ExternalInput {
  let endpoint: string | null = null;
  if (input.endpoint) {
    const checked = checkEndpoint(input.endpoint);
    if ("error" in checked) throw new ORPCError("BAD_REQUEST", { message: checked.error });
    endpoint = checked.endpoint;
  } else if (input.provider !== "aws") {
    throw new ORPCError("BAD_REQUEST", { message: "This provider needs an endpoint" });
  }
  return { ...input, endpoint };
}

/** The provider's own words ("AccessDenied", "NoSuchBucket"), shown in the form. */
async function probe(input: ExternalInput): Promise<void> {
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
      getPlan(accountId, customerDataOf(context)),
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
        getPlan(userId, customerDataOf(context)),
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
      const [buckets, limit] = await Promise.all([
        listBuckets(userId),
        getBucketLimit(userId, customerDataOf(context)),
      ]);
      // Enforced here rather than as an Autumn balance - see getBucketLimit.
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

  // No `delete` here: the sweep needs the R2 binding, which the routers can't
  // name (see context.ts). Lives at DELETE /buckets/:bucketId in
  // routes/buckets.ts instead.
};
