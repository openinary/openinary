"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useOpeninary } from "../provider/openinary-provider";
import { assertOk } from "../lib/http-error";
import { getMediaType } from "../media-type";
import type { StorageFolder, StorageFile, StorageLevel } from "../types";

export type { StorageFolder, StorageFile, StorageLevel } from "../types";

type ApiLevelResponse = {
  path: string;
  folders: StorageFolder[];
  files: { name: string; path: string; size?: number; mtime?: string }[];
};

export const storageKeys = {
  all: ["openinary", "storage-tree"] as const,
  level: (apiBaseUrl: string, path: string) =>
    [...storageKeys.all, apiBaseUrl, path] as const,
  stats: (apiBaseUrl: string) => ["openinary", "storage-stats", apiBaseUrl] as const,
};

/** One directory level of storage, loaded lazily per folder. */
export function useStorageLevel(path: string) {
  const { apiBaseUrl, fetch } = useOpeninary();

  return useQuery({
    queryKey: storageKeys.level(apiBaseUrl, path),
    queryFn: async (): Promise<StorageLevel> => {
      const res = await fetch(`${apiBaseUrl}/storage?path=${encodeURIComponent(path)}`);

      assertOk(res);

      const json: ApiLevelResponse = await res.json();

      const files: StorageFile[] = [];
      for (const file of json.files) {
        const type = getMediaType(file.name);
        if (!type) continue;
        files.push({ id: file.path, type, ...file });
      }

      return { path: json.path, folders: json.folders, files };
    },
  });
}

/** Refetches every mounted storage level; await it to know the new listing is in. */
export function invalidateStorage(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: storageKeys.all });
}
