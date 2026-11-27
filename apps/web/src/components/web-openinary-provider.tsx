"use client";

import { OpeninaryProvider } from "@openinary/ui";
import { can } from "shared/permissions";

import { ActiveBucketProvider, inBucket, useActiveBucket } from "@/components/active-bucket";
import { useRole } from "@/lib/auth-client";

/**
 * OpeninaryProvider with the session's role applied: a viewer gets the media
 * library read-only (no upload, new folder, rename, move or delete). Writable
 * until the role is known, since nearly everyone can write and the API refuses
 * a viewer's write anyway; hiding controls only once we know saves everyone
 * else a flash of them appearing.
 *
 * Both base URLs point at the bucket being browsed: /b/{id} for a connected
 * bucket, the root for the default one. The API answers its instance routes
 * (onboarding, keys, buckets...) under /b/{id} as well.
 */
export function WebOpeninaryProvider(props: {
  apiBaseUrl: string;
  transformBaseUrl?: string;
  children: React.ReactNode;
}) {
  return (
    <ActiveBucketProvider>
      <BucketScopedProvider {...props} />
    </ActiveBucketProvider>
  );
}

function BucketScopedProvider({
  apiBaseUrl,
  transformBaseUrl,
  children,
}: {
  apiBaseUrl: string;
  transformBaseUrl?: string;
  children: React.ReactNode;
}) {
  const role = useRole();
  const readOnly = role !== undefined && !can(role, "media:write");
  const { bucketId } = useActiveBucket();

  return (
    <OpeninaryProvider
      apiBaseUrl={inBucket(apiBaseUrl, bucketId)}
      // Same default as the provider's (the API base without "/api"), taken
      // before the bucket is appended.
      transformBaseUrl={inBucket(transformBaseUrl ?? apiBaseUrl.replace(/\/api\/?$/, ""), bucketId)}
      readOnly={readOnly}
    >
      {children}
    </OpeninaryProvider>
  );
}
