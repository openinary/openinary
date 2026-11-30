"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOpeninary } from "../provider/openinary-provider";
import { storageKeys } from "./use-storage-tree";
import type { OpeninaryConfig } from "../provider/openinary-provider";
import { assertOk } from "../lib/http-error";

type StorageStats = {
  storage: { size: number; fileCount: number };
  cache: { size: number; fileCount: number };
  updatedAt?: string;
};

async function fetchStorageStats({ apiBaseUrl, fetch }: OpeninaryConfig): Promise<StorageStats> {
  const res = await fetch(`${apiBaseUrl}/storage/stats`);

  assertOk(res);

  return res.json();
}

async function recalculateStorageStats({ apiBaseUrl, fetch }: OpeninaryConfig): Promise<StorageStats> {
  const res = await fetch(`${apiBaseUrl}/storage/stats/recalculate`, { method: "POST" });

  assertOk(res);

  return res.json();
}

async function clearCache({ apiBaseUrl, fetch }: OpeninaryConfig): Promise<void> {
  const res = await fetch(`${apiBaseUrl}/storage/cache/clear`, { method: "POST" });

  assertOk(res);
}

export function useStorageStats() {
  const openinary = useOpeninary();

  return useQuery({
    queryKey: storageKeys.stats(openinary.apiBaseUrl),
    queryFn: () => fetchStorageStats(openinary),
  });
}

export function useRecalculateStorageStats() {
  const openinary = useOpeninary();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => recalculateStorageStats(openinary),
    onSuccess: (stats) => {
      queryClient.setQueryData(storageKeys.stats(openinary.apiBaseUrl), stats);
    },
  });
}

export function useClearCache() {
  const openinary = useOpeninary();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => clearCache(openinary),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: storageKeys.stats(openinary.apiBaseUrl) });
    },
  });
}
