"use client";

import {
  BucketsScreen,
  providerById,
  useBuckets,
  type BucketView,
  type WsBucket,
  type WsEnv,
  type WsStats,
} from "@openinary/dashboard";
import { useOpeninary } from "@openinary/ui";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { can } from "shared/permissions";

import { useActiveBucket } from "@/components/active-bucket";
import { useRole } from "@/lib/auth-client";

type StatsBody = {
  storage: { size: number; fileCount: number };
  cache: { size: number; fileCount: number };
  updatedAt?: string;
};
const toStats = (b: StatsBody): WsStats => ({
  bytes: b.storage.size,
  files: b.storage.fileCount,
  cacheBytes: b.cache.size,
  cacheFiles: b.cache.fileCount,
  at: b.updatedAt ?? null,
});
// The key @openinary/ui's useStorageStats uses, so both read one cache.
const statsKey = (base: string) => ["openinary", "storage-stats", base];
const ENVS_KEY = ["openinary", "bucket-environments"];
const BUCKETS_KEY = ["openinary", "buckets"];

type EnvsBody = { environments: WsEnv[]; assigned: Record<string, string> };

/** The environments and which bucket wears which ("disk": this server's disk). */
export function useBucketEnvs() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const root = apiBaseUrl.replace(/\/b\/[^/]+\/?$/, "");
  return useQuery({
    queryKey: ENVS_KEY,
    queryFn: async (): Promise<EnvsBody> => {
      const res = await fetch(`${root}/buckets/environments`);
      if (!res.ok) throw new Error("Could not load the environments");
      return res.json();
    },
  });
}

/** Settings > Buckets on a self-hosted instance: the shared screen over /buckets and /storage. */
export function BucketsTab() {
  const router = useRouter();
  const { setBucketId } = useActiveBucket();
  const canManage = can(useRole(), "settings:manage");
  const { apiBaseUrl, fetch } = useOpeninary();
  const queryClient = useQueryClient();
  const root = apiBaseUrl.replace(/\/b\/[^/]+\/?$/, "");
  const buckets = useBuckets();
  const envs = useBucketEnvs();

  const call = async (url: string, method: string, body?: unknown) => {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || "Something went wrong");
    return json;
  };
  const refresh = (key: unknown[]) => queryClient.invalidateQueries({ queryKey: key });

  const list = buckets.data ?? [];
  const hasEnv = list.some((b) => b.source === "env");
  // With neither STORAGE_* nor a default bucket, the root serves local disk.
  const diskIsRoot = buckets.isSuccess && !list.some((b) => b.isDefault);
  type Target = BucketView | "disk";
  const targets: Target[] = [...(diskIsRoot ? (["disk"] as const) : []), ...list];
  const baseOf = (t: Target) => (t === "disk" || t.isDefault ? root : `${root}/b/${t.id}`);

  const stats = useQueries({
    queries: targets.map((t) => ({
      queryKey: statsKey(baseOf(t)),
      queryFn: async () => {
        const res = await fetch(`${baseOf(t)}/storage/stats`);
        if (!res.ok) throw new Error("Could not load the storage");
        return (await res.json()) as StatsBody;
      },
    })),
  });
  const assigned = envs.data?.assigned ?? {};

  const toWs = (t: Target, i: number): WsBucket => {
    const q = stats[i];
    const s = q?.data ? toStats(q.data) : q?.isError ? null : undefined;
    if (t === "disk")
      return {
        id: "disk",
        name: "This server's disk",
        provider: "disk",
        isDefault: true,
        envId: assigned.disk ?? null,
        stats: s,
        details: [["Folder", <span className="mono">public/ on the API server</span>]],
        desc: "Files in the API server's public/ folder",
        canRename: false,
        canRemove: false,
        canDefault: false,
      };
    const env = t.source === "env";
    const p = env ? null : providerById(t.provider);
    const where = t.prefix ? `${t.bucketName}/${t.prefix}` : t.bucketName;
    return {
      id: t.id,
      name: t.name,
      provider: env ? "env" : p!.id,
      where,
      isDefault: t.isDefault,
      connection: env ? null : t,
      envId: assigned[t.id] ?? null,
      stats: s,
      region: t.region,
      details: [
        ["Provider", env ? "S3, from STORAGE_* variables" : p!.label],
        ["Region", <span className="mono">{t.region || "auto"}</span>],
        ...(t.endpoint ? ([["Endpoint", <span className="mono">{t.endpoint}</span>]] as [string, React.ReactNode][]) : []),
        ["Bucket", <span className="mono">{where}</span>],
        ...(t.accessKeyHint ? ([["Access key", <span className="mono">{t.accessKeyHint}</span>]] as [string, React.ReactNode][]) : []),
        ...(t.publicUrl ? ([["Public URL", <span className="mono">{t.publicUrl}</span>]] as [string, React.ReactNode][]) : []),
      ],
      createdAt: t.createdAt,
      canRename: !env,
      canRemove: !env,
      canDefault: !env && !hasEnv,
      canEditKeys: !env,
    };
  };

  return (
    <BucketsScreen
      buckets={buckets.isSuccess ? targets.map(toWs) : undefined}
      envs={envs.data?.environments ?? []}
      loading={buckets.isLoading}
      error={buckets.isError ? "Couldn't load the buckets." : null}
      onRetry={() => void buckets.refetch()}
      canManage={canManage}
      add={{ canAdd: true }}
      addLabel="Connect bucket"
      ops={{
        open: (b) => {
          setBucketId(b.isDefault || b.id === "disk" ? null : b.id);
          router.push("/");
        },
        setDefault: hasEnv
          ? undefined
          : async (b) => {
              await call(`${root}/buckets/${b.id}/default`, "POST");
              setBucketId(null);
              // Every listing at the root now reads another bucket.
              await refresh(["openinary"]);
            },
        rename: async (b, name) => {
          await call(`${root}/buckets/${b.id}`, "PATCH", { name });
          await refresh(BUCKETS_KEY);
        },
        remove: async (b) => {
          await call(`${root}/buckets/${b.id}`, "DELETE");
          await Promise.all([refresh(BUCKETS_KEY), refresh(ENVS_KEY)]);
        },
        measure: async (b) => {
          const t = targets.find((x) => (x === "disk" ? "disk" : x.id) === b.id);
          if (!t) return;
          const body = await call(`${baseOf(t)}/storage/stats/recalculate`, "POST");
          queryClient.setQueryData(statsKey(baseOf(t)), body);
        },
        clearCache: async (b) => {
          const t = targets.find((x) => (x === "disk" ? "disk" : x.id) === b.id);
          if (!t) return;
          await call(`${baseOf(t)}/storage/cache/clear`, "POST");
          await refresh(statsKey(baseOf(t)));
        },
        setEnv: async (b, environmentId) => {
          await call(`${root}/buckets/${b.id}/environment`, "POST", { environmentId });
          await refresh(ENVS_KEY);
        },
        save: async (change, editing, envId) => {
          const json = editing
            ? await call(`${root}/buckets/${editing.id}`, "PATCH", change)
            : await call(`${root}/buckets`, "POST", change);
          const saved = json.bucket as BucketView;
          if (!editing && envId) await call(`${root}/buckets/${saved.id}/environment`, "POST", { environmentId: envId });
          await Promise.all([refresh(BUCKETS_KEY), refresh(ENVS_KEY)]);
          return { id: saved.id, name: saved.name };
        },
        env: {
          create: async (name, color) => {
            const json = await call(`${root}/buckets/environments`, "POST", { name, color });
            await refresh(ENVS_KEY);
            return json.environment as WsEnv;
          },
          update: async (id, change) => {
            await call(`${root}/buckets/environments/${id}`, "PATCH", change);
            await refresh(ENVS_KEY);
          },
          remove: async (id) => {
            await call(`${root}/buckets/environments/${id}`, "DELETE");
            await refresh(ENVS_KEY);
          },
        },
      }}
    />
  );
}
