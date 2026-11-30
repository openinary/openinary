import {
  assertOk,
  encodePath,
  encodePathList,
  type OpeninaryFetch,
} from "@openinary/ui";
import { THUMB_FIELD } from "./shapes";

export async function fetchMissingThumbnails(
  fetchImpl: OpeninaryFetch,
  apiBaseUrl: string,
  paths: string[],
): Promise<string[]> {
  if (paths.length === 0) return [];
  const res = await fetchImpl(
    `${apiBaseUrl}/storage/thumbnails-missing?paths=${encodePathList(paths)}`,
  );
  assertOk(res);
  const json = (await res.json()) as { missing: string[] };
  return json.missing;
}

// One webp blob per asset: the server stores it under the single key every
// dashboard preview of that asset resolves to (see worker/app.ts's
// thumbnailCacheKey, and DASHBOARD_THUMB_FORMAT for why content negotiation
// isn't in play here).
export async function uploadThumbnail(
  fetchImpl: OpeninaryFetch,
  apiBaseUrl: string,
  path: string,
  blob: Blob,
): Promise<void> {
  const formData = new FormData();
  formData.append(THUMB_FIELD, blob, `${THUMB_FIELD}.webp`);
  const res = await fetchImpl(
    `${apiBaseUrl}/storage/${encodePath(path)}/thumbnail`,
    { method: "POST", body: formData },
  );
  if (!res.ok)
    throw new Error(`Thumbnail upload failed with status ${res.status}`);
}
