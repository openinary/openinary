// The Videos playground's browser-encoded renditions of one file, for the
// asset detail. They have no video_job row (no container ran, nothing to
// bill), and cache/ keys are md5 hashes nobody can list per file, so each
// upload also records itself in a small index next to them. The index carries
// the original's path metadata, so deleting or moving the file sweeps it
// with the renditions (deleteCachedTransformations).

import { createHash } from "node:crypto";
import { DERIVATIVE_PREFIX, ORIGINAL_PATH_METADATA } from "@openinary/core/url";

export interface BrowserRendition {
  /** The URL segment, "w_640,so_2,eo_8,f_webm". */
  segment: string;
  /** Where the rendition itself is stored. */
  key: string;
  size: number;
  savedAt: number;
}

const indexKey = (fullPath: string) =>
  `${DERIVATIVE_PREFIX}${createHash("md5").update(`renditions:${fullPath}`).digest("hex")}.json`;

async function read(bucket: R2Bucket, fullPath: string): Promise<BrowserRendition[]> {
  const obj = await bucket.get(indexKey(fullPath));
  if (!obj) return [];
  try {
    return (await obj.json()) as BrowserRendition[];
  } catch {
    return [];
  }
}

// ponytail: read-modify-write, so two renditions saved in the same instant can
// drop one entry (the rendition itself stays served); fine for one user's clicks.
export async function recordBrowserRendition(bucket: R2Bucket, fullPath: string, entry: BrowserRendition) {
  const list = (await read(bucket, fullPath)).filter((r) => r.segment !== entry.segment);
  list.unshift(entry);
  await bucket.put(indexKey(fullPath), JSON.stringify(list.slice(0, 50)), {
    httpMetadata: { contentType: "application/json" },
    customMetadata: { [ORIGINAL_PATH_METADATA]: encodeURIComponent(fullPath) },
  });
}

/** The recorded renditions still in the bucket, newest first. */
export async function browserRenditions(bucket: R2Bucket, fullPath: string): Promise<BrowserRendition[]> {
  const list = await read(bucket, fullPath);
  const alive = await Promise.all(list.map((r) => bucket.head(r.key)));
  return list.filter((_, i) => alive[i]);
}

/** The engine's params for a playground segment, as renditionLabel reads them. */
export function renditionParams(segment: string): Record<string, number | string> {
  const p: Record<string, number | string> = {};
  for (const tok of segment.split(",")) {
    const [k, v] = [tok.slice(0, tok.indexOf("_")), tok.slice(tok.indexOf("_") + 1)];
    if (k === "w") p.width = Number(v);
    else if (k === "so") p.startOffset = Number(v);
    else if (k === "eo") p.endOffset = Number(v);
    else if (k === "f") p.format = v;
  }
  return p;
}
