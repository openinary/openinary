"use client";

import { useOpeninary } from "@openinary/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { ProviderId } from "./providers";

/** A bucket as GET /buckets shows it. Never carries the secret key. */
export type BucketView = {
  id: string;
  name: string;
  /** "env": STORAGE_* in the environment, read-only here. */
  source: "env" | "dashboard";
  provider: ProviderId | null;
  endpoint: string | null;
  region: string;
  bucketName: string;
  prefix: string | null;
  publicUrl: string | null;
  accessKeyHint: string;
  isDefault: boolean;
  createdAt: string | null;
};

/** What connecting (or reconnecting) a bucket sends. */
export type BucketConnection = {
  name: string;
  provider: ProviderId;
  region: string;
  endpoint: string | null;
  bucketName: string;
  prefix: string;
  accessKeyId: string;
  secretAccessKey: string;
};

const KEY = ["openinary", "buckets"];

/**
 * The instance's buckets. Keyed without the API base: the dashboard moves its
 * base onto the bucket it browses, and the answer is the same from any of them.
 */
export function useBuckets() {
  const { apiBaseUrl, fetch } = useOpeninary();
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<BucketView[]> => {
      const res = await fetch(`${apiBaseUrl}/buckets`);
      if (!res.ok) throw new Error("Could not load the buckets");
      return (await res.json()).buckets;
    },
  });
}

export function useBucketMutations() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const queryClient = useQueryClient();

  const call = async (path: string, method: string, body?: unknown) => {
    const res = await fetch(`${apiBaseUrl}/buckets${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || "Something went wrong");
    return json;
  };
  const settle = { onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }) };

  return {
    create: useMutation({
      mutationFn: (connection: BucketConnection) => call("", "POST", connection),
      ...settle,
    }),
    update: useMutation({
      mutationFn: ({ id, change }: { id: string; change: BucketConnection | { name: string } }) =>
        call(`/${id}`, "PATCH", change),
      ...settle,
    }),
    makeDefault: useMutation({
      mutationFn: (id: string) => call(`/${id}/default`, "POST"),
      // Every listing at the root now reads another bucket.
      onSettled: () => queryClient.invalidateQueries({ queryKey: ["openinary"] }),
    }),
    disconnect: useMutation({
      mutationFn: (id: string) => call(`/${id}`, "DELETE"),
      ...settle,
    }),
  };
}
