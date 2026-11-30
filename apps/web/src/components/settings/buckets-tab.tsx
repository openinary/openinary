"use client";

import { BucketsPanel } from "@openinary/dashboard";
import { useRouter } from "next/navigation";
import { can } from "shared/permissions";

import { useActiveBucket } from "@/components/active-bucket";
import { useRole } from "@/lib/auth-client";

/** Settings › Buckets. Browsing one takes you to its files. */
export function BucketsTab() {
  const router = useRouter();
  const { bucketId, setBucketId } = useActiveBucket();

  return (
    <BucketsPanel
      active={bucketId}
      onBrowse={(id, stay) => {
        setBucketId(id);
        if (!stay) router.push("/");
      }}
      canManage={can(useRole(), "settings:manage")}
    />
  );
}
