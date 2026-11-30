"use client";

import { useEffect, useRef, useState } from "react";
import { useOpeninary } from "../provider/openinary-provider";
import type { OpeninaryConfig } from "../provider/openinary-provider";
import { assertOk } from "../lib/http-error";
import { encodePathList } from "../lib/utils";
import type { MediaType } from "../types";

export type FolderSummary = {
  itemCount: number;
  truncated: boolean;
  previewItems: { path: string; type: MediaType }[];
};

const BATCH_DELAY_MS = 40;

async function fetchFolderSummaries(
  { apiBaseUrl, fetch }: OpeninaryConfig,
  paths: string[],
): Promise<Record<string, FolderSummary>> {
  const res = await fetch(
    `${apiBaseUrl}/storage/folder-summaries?paths=${encodePathList(paths)}`,
  );
  assertOk(res);
  const json: { summaries: Record<string, FolderSummary> } = await res.json();
  return json.summaries;
}

/**
 * Fetches folder summaries (item count + preview thumbnails) only for the
 * given paths - meant to be driven by a virtualizer so only currently
 * rendered folder tiles trigger a request, instead of every subfolder in a
 * level up front. Paths requested within the same BATCH_DELAY_MS window are
 * coalesced into a single call. Already-fetched paths are cached for the
 * lifetime of this hook instance and never refetched.
 */
export function useFolderSummaries(visiblePaths: string[]): Record<string, FolderSummary> {
  const openinary = useOpeninary();
  const [summaries, setSummaries] = useState<Record<string, FolderSummary>>({});
  const knownRef = useRef<Set<string>>(new Set());
  const pendingRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const toFetch = visiblePaths.filter((p) => !knownRef.current.has(p));
    if (toFetch.length === 0) return;

    for (const p of toFetch) {
      knownRef.current.add(p);
      pendingRef.current.add(p);
    }

    if (timerRef.current) return;

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const batch = [...pendingRef.current];
      pendingRef.current.clear();
      if (batch.length === 0) return;

      fetchFolderSummaries(openinary, batch)
        .then((fetched) => {
          setSummaries((prev) => ({ ...prev, ...fetched }));
        })
        .catch(() => {
          // best-effort: failed paths stay unknown and can be retried
          // if they scroll out and back into view
          for (const p of batch) knownRef.current.delete(p);
        });
    }, BATCH_DELAY_MS);
  }, [visiblePaths, openinary]);

  return summaries;
}
