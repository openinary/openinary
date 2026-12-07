"use client";

import { useQuery } from "@tanstack/react-query";

export interface VersionInfo {
  version: string;
  /** The newest release on GitHub, or null when it could not be asked. */
  latest: string | null;
  updateAvailable: boolean;
}

export function useVersionInfo() {
  return useQuery({
    queryKey: ["web-version"],
    queryFn: async (): Promise<VersionInfo> => (await fetch("/api/version")).json(),
    staleTime: 60 * 60 * 1000,
  });
}

/** This instance's version ("latest" when unknown), null while loading. */
export function useVersion() {
  return useVersionInfo().data?.version ?? null;
}
