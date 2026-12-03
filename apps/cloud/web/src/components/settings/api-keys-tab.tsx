"use client";

import { KeysScreen } from "@openinary/dashboard";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { orpc } from "@/utils/orpc";

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? null;

/** Settings > API keys on Cloud: the shared screen over orpc.apiKey. */
export function ApiKeysTab() {
  const queryClient = useQueryClient();
  const keys = useQuery(orpc.apiKey.list.queryOptions());
  const buckets = useQuery(orpc.bucket.list.queryOptions());
  const envs = useQuery(orpc.bucket.environments.queryOptions());
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.apiKey.list.key() });
  const create = useMutation(orpc.apiKey.create.mutationOptions({ onSuccess: refresh }));
  const rename = useMutation(orpc.apiKey.rename.mutationOptions({ onSuccess: refresh }));
  const remove = useMutation(orpc.apiKey.delete.mutationOptions({ onSuccess: refresh }));

  const list = buckets.data ?? [];
  return (
    <KeysScreen
      keys={keys.data?.map((k) => ({
        id: k.id,
        name: k.name,
        start: k.start,
        bucketId: k.bucketId ?? "",
        createdBy: k.createdBy,
        lastUsed: k.lastRequest,
        createdAt: k.createdAt,
        expiresAt: k.expiresAt,
      }))}
      loading={keys.isLoading}
      error={keys.isError ? "Couldn't load the API keys." : null}
      onRetry={() => void keys.refetch()}
      baseUrl={SERVER_URL}
      buckets={list.map((b) => ({ id: b.id, name: b.name, env: envs.data?.find((e) => e.id === b.environmentId) ?? null }))}
      defaultBucket={list.find((b) => b.active)?.id ?? null}
      ops={{
        create: async (name, bucketId, days) => (await create.mutateAsync({ name, bucketId, expiresInDays: days })).key,
        rename: (keyId, name) => rename.mutateAsync({ keyId, name }),
        revoke: (keyId) => remove.mutateAsync({ keyId }),
      }}
    />
  );
}
