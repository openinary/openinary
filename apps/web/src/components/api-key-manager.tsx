"use client";

import { KeysScreen, useBuckets, type WsEnv } from "@openinary/dashboard";
import { useOpeninary } from "@openinary/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { useActiveBucket } from "@/components/active-bucket";
import { rememberHasApiKey } from "@/components/dashboard-providers";
import { API_BASE_URL } from "@/lib/api-base-url";

/** "default" or a connected bucket's id: one key, one bucket. */
const DEFAULT_BUCKET = "default";
const DAY_SECONDS = 24 * 60 * 60;

type KeyRow = {
  id: string;
  name: string | null;
  start: string | null;
  expiresAt: string | null;
  createdAt: string;
  lastRequest: string | null;
  createdBy: string | null;
  bucketId: string;
};

/** Settings > API keys on a self-hosted instance: the shared screen over /api-keys. */
export function ApiKeyManager() {
  const queryClient = useQueryClient();
  const { apiBaseUrl, fetch } = useOpeninary();
  const root = apiBaseUrl.replace(/\/b\/[^/]+\/?$/, "");
  const buckets = useBuckets();
  const { bucketId: browsing } = useActiveBucket();
  // Absolute, from the page's origin: known only in the browser.
  const [baseUrl, setBaseUrl] = useState<string | null>(null);
  useEffect(() => setBaseUrl(new URL(API_BASE_URL, window.location.origin).href.replace(/\/+$/, "")), []);

  const call = async (path: string, init?: RequestInit) => {
    const res = await fetch(`${root}/api-keys${path}`, init);
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.message || body?.error || "Something went wrong");
    return body;
  };
  const keys = useQuery({
    queryKey: ["openinary", "api-keys", root],
    queryFn: async (): Promise<KeyRow[]> => {
      const { keys } = await call("/list");
      rememberHasApiKey(queryClient, keys.length);
      return keys;
    },
  });
  const envs = useQuery({
    queryKey: ["openinary", "bucket-environments"],
    queryFn: async (): Promise<{ environments: WsEnv[]; assigned: Record<string, string> }> => {
      const res = await fetch(`${root}/buckets/environments`);
      if (!res.ok) throw new Error("Could not load the environments");
      return res.json();
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["openinary", "api-keys", root] });

  const list = buckets.data ?? [];
  const def = list.find((b) => b.isDefault);
  const envOf = (id: string) => {
    const e = envs.data?.assigned[id];
    return envs.data?.environments.find((x) => x.id === e) ?? null;
  };
  const options = [
    // The default bucket: the root routes, whichever bucket that is.
    { id: DEFAULT_BUCKET, name: def?.name ?? "This server's disk", env: envOf(def?.id ?? (list.some((b) => b.source === "env") ? "env" : "disk")) },
    ...list.filter((b) => b.source === "dashboard" && !b.isDefault).map((b) => ({ id: b.id, name: b.name, env: envOf(b.id) })),
  ];

  return (
    <KeysScreen
      keys={keys.data?.map((k) => ({
        id: k.id,
        name: k.name,
        start: k.start,
        // A key for the bucket that is now the default reads the root routes.
        bucketId: k.bucketId === def?.id ? DEFAULT_BUCKET : k.bucketId,
        createdBy: k.createdBy,
        lastUsed: k.lastRequest,
        createdAt: k.createdAt,
        expiresAt: k.expiresAt,
      }))}
      loading={keys.isLoading}
      error={keys.isError ? "Couldn't load the API keys." : null}
      onRetry={() => void keys.refetch()}
      baseUrl={baseUrl}
      buckets={options}
      defaultBucket={browsing ?? DEFAULT_BUCKET}
      ops={{
        create: async (name, bucketId, days) => {
          // Through the API, which checks the bucket exists before limiting the key to it.
          const body = await call("/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, expiresIn: days * DAY_SECONDS, bucketId }),
          });
          if (!body?.apiKey?.key) throw new Error("Failed to create API key");
          await refresh();
          return body.apiKey.key as string;
        },
        rename: async (id, name) => {
          await call(`/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
          await refresh();
        },
        revoke: async (id) => {
          await call(`/${id}`, { method: "DELETE" });
          await refresh();
        },
      }}
    />
  );
}
