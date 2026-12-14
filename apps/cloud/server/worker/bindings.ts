import type { CustomerData } from "../shared/autumn.js";
import type { DeliveryEvent } from "./lib/delivery-log.js";
import type { OwnerKv } from "./owner-cache.js";

/**
 * The Worker bindings the routers use, described by what they call. The
 * routers are also type-checked by apps/cloud/web and apps/cloud/admin through
 * the "cloud-server/router" type export, where the wrangler-generated `Env`
 * and @cloudflare/workers-types are not in scope. worker/app.ts passes the
 * real `Env` in without a cast, so a binding that stops matching this shape
 * fails the Worker's type-check.
 */
export type Bindings = {
  /** The R2 binding, narrowed to the listing and deleting a teardown sweeps with. */
  MEDIA_BUCKET: MediaSweep;
  USAGE_METER: {
    idFromName(name: string): unknown;
    get(id: unknown): {
      recent(): Promise<{ events: DeliveryEvent[]; pendingCdn: number }>;
      pending(): Promise<number>;
      apiUploadSeen(): Promise<boolean>;
      onboarded(): Promise<boolean>;
      markOnboarded(): Promise<void>;
      trackStorage(bytes: number, customer?: CustomerData): Promise<void>;
      forgetBucket(bucketId: string): Promise<void>;
      topPaths(since: number, limit: number): Promise<{ b: string; p: string; n: number }[]>;
      refused(since: number): Promise<{ since: number | null; days: { day: number; n: number }[] }>;
      wipe(): Promise<void>;
    };
  };
  BUCKET_OWNERS: OwnerKv;
};

/** The R2 calls that list and delete objects; the real binding satisfies it. */
export type MediaSweep = {
  list(options: {
    prefix: string;
    cursor?: string;
    limit?: number;
    include?: "customMetadata"[];
  }): Promise<{
    objects: SweptObject[];
    truncated: boolean;
    cursor?: string;
  }>;
  delete(keys: string | string[]): Promise<void>;
};

export type SweptObject = {
  key: string;
  size: number;
  customMetadata?: Record<string, string>;
};
