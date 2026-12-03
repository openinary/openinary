"use client";

import { BucketsScreen, providerById, type WsBucket } from "@openinary/dashboard";
import { invalidateStorage } from "@openinary/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { Logo } from "@/components/logo";
import { useUpgrade } from "@/components/settings/upgrade";
import { useBucketSwitch } from "@/components/sidebar/bucket-switch-context";
import { useAccount } from "@/hooks/use-account";
import { orpc } from "@/utils/orpc";

/**
 * Managed buckets are prefixes of the one R2 bucket Openinary runs, so they
 * all live where it does: its location hint, set when it was created.
 */
const MANAGED_REGION = "Western Europe (WEUR)";

// Not oRPC procedures: the sweep and the stats need the Worker's R2/KV
// bindings, which the oRPC context has no access to (apps/cloud/server/worker/app.ts).
// For a bucket in the customer's own storage DELETE only disconnects.
async function bucketRequest(bucketId: string, action = "", method = "POST") {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URL}/buckets/${bucketId}${action && `/${action}`}`, {
    method,
    credentials: "include",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message ?? "Request failed");
  }
}

const mono = (v: React.ReactNode) => <span className="mono">{v}</span>;

/** Settings > Buckets on Cloud: the shared screen over orpc.bucket. */
export function BucketsTab() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const buckets = useQuery(orpc.bucket.list.queryOptions());
  const quota = useQuery(orpc.bucket.quota.queryOptions());
  const envs = useQuery(orpc.bucket.environments.queryOptions());
  const { switchToBucket } = useBucketSwitch();
  const account = useAccount();
  const canManage = account.can("bucket.manage");
  const upgrade = useUpgrade("buckets");

  const create = useMutation(orpc.bucket.create.mutationOptions());
  const connect = useMutation(orpc.bucket.connect.mutationOptions());
  const reconnect = useMutation(orpc.bucket.reconnect.mutationOptions());
  const rename = useMutation(orpc.bucket.rename.mutationOptions());
  const setDefault = useMutation(orpc.bucket.setDefault.mutationOptions());
  const setEnvironment = useMutation(orpc.bucket.setEnvironment.mutationOptions());
  const createEnvironment = useMutation(orpc.bucket.createEnvironment.mutationOptions());
  const updateEnvironment = useMutation(orpc.bucket.updateEnvironment.mutationOptions());
  const deleteEnvironment = useMutation(orpc.bucket.deleteEnvironment.mutationOptions());

  // Both, always: the quota's `used` count moves with every create and delete.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.bucket.list.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.bucket.quota.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.bucket.environments.key() }),
    ]);

  const atLimit = !!quota.data && quota.data.used >= quota.data.limit;
  // At the limit on Free, Add bucket opens the upgrade dialog instead, for
  // whoever can pay (`external` marks a plan from pay as you go up).
  const canUpgrade = atLimit && !quota.data?.external && account.can("billing");

  const list: WsBucket[] | undefined = buckets.data?.map((b) => {
    const c = b.connection;
    const p = c ? providerById(c.provider) : null;
    const where = c ? (c.prefix ? `${c.bucketName}/${c.prefix}` : (c.bucketName ?? "")) : null;
    return {
      id: b.id,
      name: b.name,
      provider: p ? p.id : "openinary",
      where,
      isDefault: b.isDefault,
      managed: !c,
      connection: c
        ? {
            id: b.id,
            name: b.name,
            source: "dashboard",
            provider: p!.id,
            endpoint: c.endpoint,
            region: c.region ?? "auto",
            bucketName: c.bucketName ?? "",
            prefix: c.prefix,
            publicUrl: null,
            accessKeyHint: c.accessKeyHint,
            isDefault: b.isDefault,
            createdAt: b.createdAt,
          }
        : null,
      envId: b.environmentId,
      stats: {
        bytes: b.storageBytes,
        files: b.storageFileCount,
        cacheBytes: b.cacheBytes,
        cacheFiles: b.cacheFileCount,
        at: b.statsUpdatedAt,
      },
      region: c ? c.region || "auto" : MANAGED_REGION,
      desc: c ? undefined : `Managed by Openinary · ${MANAGED_REGION}`,
      details: c
        ? [
            ["Provider", p!.label],
            ["Region", mono(c.region || "auto")],
            ...(c.endpoint ? ([["Endpoint", mono(c.endpoint)]] as [string, React.ReactNode][]) : []),
            ["Bucket", mono(where)],
            ["Access key", mono(`••••${c.accessKeyHint}`)],
          ]
        : [
            ["Region", MANAGED_REGION],
            ["Billed by", "Openinary"],
          ],
      createdAt: b.createdAt,
      canEditKeys: !!c,
    };
  });

  return (
    <>
      <BucketsScreen
        buckets={list}
        envs={envs.data ?? []}
        loading={buckets.isLoading}
        error={buckets.isError ? "Couldn't load the buckets." : null}
        onRetry={() => void buckets.refetch()}
        canManage={canManage}
        mark={<Logo markOnly className="size-3.5" />}
        quota={quota.data ? { used: quota.data.used, limit: quota.data.limit } : undefined}
        add={{
          // No quota yet (loading, or it failed) means no create: the server would refuse.
          canAdd: !!quota.data && !atLimit,
          onUpgrade: canUpgrade ? upgrade.open : undefined,
          managed: { externalAllowed: !!quota.data?.external, region: MANAGED_REGION },
        }}
        addLabel="Add bucket"
        ops={{
          open: async (b) => {
            await switchToBucket(b.id);
            router.push("/");
          },
          setDefault: async (b) => {
            await setDefault.mutateAsync({ bucketId: b.id });
            await refresh();
          },
          rename: async (b, name) => {
            await rename.mutateAsync({ bucketId: b.id, name });
            await refresh();
          },
          remove: async (b) => {
            await bucketRequest(b.id, "", "DELETE");
            // The keys pinned to it are gone server-side, and the storage tree
            // still holds its listing if it was the active one.
            await Promise.all([
              refresh(),
              queryClient.invalidateQueries({ queryKey: orpc.apiKey.list.key() }),
              invalidateStorage(queryClient),
            ]);
          },
          measure: async (b) => {
            await bucketRequest(b.id, "stats/recalculate");
            await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: ["openinary", "storage-stats"] })]);
          },
          clearCache: async (b) => {
            await bucketRequest(b.id, "cache/clear");
            await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: ["openinary", "storage-stats"] })]);
          },
          setEnv: async (b, environmentId) => {
            await setEnvironment.mutateAsync({ bucketId: b.id, environmentId });
            await refresh();
          },
          save: async (change, editing, envId) => {
            if (editing) {
              if ("secretAccessKey" in change) await reconnect.mutateAsync({ bucketId: editing.id, ...change });
              else await rename.mutateAsync({ bucketId: editing.id, name: change.name });
              if (envId !== editing.envId) await setEnvironment.mutateAsync({ bucketId: editing.id, environmentId: envId });
              await refresh();
              return { id: editing.id, name: change.name };
            }
            const created =
              "secretAccessKey" in change ? await connect.mutateAsync(change) : await create.mutateAsync({ name: change.name });
            if (envId) await setEnvironment.mutateAsync({ bucketId: created.id, environmentId: envId });
            await refresh();
            return { id: created.id, name: created.name };
          },
          env: {
            create: async (name, color) => {
              const env = await createEnvironment.mutateAsync({ name, color: color as never });
              await refresh();
              return env;
            },
            update: async (environmentId, change) => {
              await updateEnvironment.mutateAsync({ environmentId, ...change } as never);
              await refresh();
            },
            remove: async (environmentId) => {
              await deleteEnvironment.mutateAsync({ environmentId });
              await refresh();
            },
          },
        }}
      />
      {upgrade.modal({
        title: quota.data?.limit === 1 ? "You've used your Free bucket" : `You've used your ${quota.data?.limit ?? ""} Free buckets`,
        desc: "Add more, or connect your own S3 bucket, with pay as you go.",
      })}
    </>
  );
}
