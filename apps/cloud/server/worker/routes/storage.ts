// /storage/*: the dashboard's file browser over one bucket's originals, and
// the client-generated dashboard thumbnails.

import {
  determineOutputFormat,
  extOf,
  legacyCloudKey,
  FOLDER_SUMMARIES_MAX_PATHS,
  type FolderSummary,
  isTransformableImageExt,
  isVideoExt,
  ORIGINAL_PATH_METADATA,
  THUMBNAILS_MISSING_MAX_PATHS,
} from "@openinary/core/url";
import { clearCacheStats, getStorageStats, setStorageStats } from "../lib/bucket.js";
import {
  copyPath,
  deletePath,
  fileMetadata,
  isRefusal,
  listFiles,
  movePath,
  renamePath,
  storageKey,
} from "../media-ops.js";
import {
  DASHBOARD_THUMB_FORMAT,
  thumbnailCacheKey,
} from "../cdn/dashboard-thumbs.js";
import { resolveStatusTarget } from "../cdn/overlay.js";
import { recordBrowserRendition } from "../browser-renditions.js";
import * as r2 from "../r2-storage.js";
import { parseLevelList, parseList, rawQuery, storageFilePath } from "./params.js";
import { type App, type Ctx, mediaOf, tenantOf } from "./tenant.js";

// A real webp thumbnail is a few to tens of KB - this just caps how much
// unmetered R2 storage a single upload can claim (the /thumbnail route
// deliberately never meters, so this is the only guard on that path).
const THUMB_MAX_BLOB_BYTES = 200 * 1024;

const ERROR_NAMES = { 400: "Bad request", 404: "Not found", 409: "Conflict" } as const;

/** A media-ops outcome in the shape @openinary/ui reads off self-hosted's /storage. */
function answer(c: Ctx, outcome: object): Response {
  if (!isRefusal(outcome)) return c.json(outcome);
  const { status, message } = outcome.refused;
  return c.json({ error: ERROR_NAMES[status], message }, status);
}

const badRequest = (c: Ctx, message: string) =>
  c.json({ error: "Bad request", message }, 400);
const notFound = (c: Ctx, message: string) =>
  c.json({ error: "Not found", message }, 404);

export function storageRoutes(app: App): void {
  app.get("/storage", async (c) => {
    try {
      return answer(c, await listFiles(tenantOf(c), c.req.query("path") ?? ""));
    } catch (error) {
      console.error("Failed to list storage contents", error);
      return c.json({ error: "Failed to list storage contents" }, 500);
    }
  });

  // Fixed sub-paths, registered before the generic "/storage/*" routes below.
  app.get("/storage/folder-summaries", async (c) => {
    const paths = parseLevelList(rawQuery(c.req.url, "paths"), FOLDER_SUMMARIES_MAX_PATHS);
    if (typeof paths === "string") return badRequest(c, paths);
    if (paths.length === 0) return c.json({ summaries: {} });
    try {
      const tenantRoot = c.get("tenantRoot");
      const summaries: Record<string, FolderSummary> = {};
      const batchSize = 16;
      for (let i = 0; i < paths.length; i += batchSize) {
        const results = await Promise.all(
          paths.slice(i, i + batchSize).map(
            async (folderPath) =>
              [
                folderPath,
                await r2.folderSummary((await mediaOf(c)), tenantRoot, folderPath),
              ] as const,
          ),
        );
        for (const [folderPath, summary] of results)
          summaries[folderPath] = summary;
      }
      return c.json({ summaries });
    } catch (error) {
      console.error("Failed to get folder summaries", error);
      return c.json({ error: "Failed to get folder summaries" }, 500);
    }
  });

  // GET /storage/thumbnails-missing?paths=a,b,c - batched check backing the
  // dashboard's client-side thumbnail generator: for each image/video path, is
  // the key its dashboard previews ask for already in the transform cache?
  // Nothing else would ever backfill it.
  app.get("/storage/thumbnails-missing", async (c) => {
    const requested = parseList(rawQuery(c.req.url, "paths"), THUMBNAILS_MISSING_MAX_PATHS);
    if (typeof requested === "string") return badRequest(c, requested);
    if (requested.length === 0) return c.json({ missing: [] });
    const tenantRoot = c.get("tenantRoot");
    try {
      const results = await Promise.all(
        requested.map(async (filePath) => {
          const ext = extOf(filePath);
          const isImage = isTransformableImageExt(ext);
          if (!isImage && !isVideoExt(ext)) return null;
          const head = await (await mediaOf(c)).head(
            thumbnailCacheKey(`${tenantRoot}/${filePath}`, isImage),
          );
          return head ? null : filePath;
        }),
      );
      return c.json({ missing: results.filter((p): p is string => p !== null) });
    } catch (error) {
      console.error("Failed to check missing thumbnails", error);
      return c.json({ error: "Failed to check missing thumbnails" }, 500);
    }
  });

  // A cached snapshot (see shared/db/schema/bucket.ts for why it isn't
  // live-scanned on every read), scoped to the caller's active bucket.
  app.get("/storage/stats", async (c) => {
    try {
      return c.json(await getStorageStats(c.get("bucketId")));
    } catch (error) {
      console.error("Failed to get storage stats", error);
      return c.json({ error: "Failed to get storage stats" }, 500);
    }
  });

  app.post("/storage/stats/recalculate", async (c) => {
    const tenantRoot = c.get("tenantRoot");
    try {
      const media = await mediaOf(c);
      const stats = {
        storage: r2.footprint(await r2.listOriginals(media, tenantRoot)),
        cache: r2.footprint(await r2.listCacheForTenant(media, tenantRoot)),
      };
      const updatedAt = await setStorageStats(c.get("bucketId"), stats);
      return c.json({ ...stats, updatedAt });
    } catch (error) {
      console.error("Failed to recalculate storage stats", error);
      return c.json({ error: "Failed to recalculate storage stats" }, 500);
    }
  });

  app.post("/storage/cache/clear", async (c) => {
    try {
      await r2.deleteCacheForTenant((await mediaOf(c)), c.get("tenantRoot"));
      await clearCacheStats(c.get("bucketId"));
      return c.body(null, 204);
    } catch (error) {
      console.error("Failed to clear cache", error);
      return c.json({ error: "Failed to clear cache" }, 500);
    }
  });

  app.get("/storage/folders", async (c) => {
    try {
      return c.json({
        folders: await r2.listFolderPaths((await mediaOf(c)), c.get("tenantRoot")),
      });
    } catch (error) {
      console.error("Failed to list storage folders", error);
      return c.json({ error: "Failed to list storage folders" }, 500);
    }
  });

  // The Home's "Recent uploads" and "+N this week" (r2.listRecent).
  app.get("/storage/recent", async (c) => {
    const limit = Math.max(1, Math.min(20, Number(c.req.query("limit")) || 5));
    try {
      return c.json(await r2.listRecent(await mediaOf(c), c.get("tenantRoot"), limit));
    } catch (error) {
      console.error("Failed to list recent files", error);
      return c.json({ error: "Failed to list recent files" }, 500);
    }
  });

  app.get("/storage/*", async (c) => {
    const requestPath = new URL(c.req.url).pathname;
    if (!requestPath.endsWith("/metadata")) return c.notFound();
    return answer(c, await fileMetadata(tenantOf(c), storageFilePath(requestPath, /\/metadata$/)));
  });

  app.delete("/storage/*", async (c) =>
    answer(c, await deletePath(tenantOf(c), storageFilePath(new URL(c.req.url).pathname))),
  );

  // PATCH /storage/* { name }
  app.patch("/storage/*", async (c) => {
    const filePath = storageFilePath(new URL(c.req.url).pathname);
    if (!filePath) return badRequest(c, "File path is required");
    let body: { name?: unknown } = {};
    try {
      body = await c.req.json();
    } catch {
      return badRequest(c, "Invalid JSON body");
    }
    return answer(c, await renamePath(tenantOf(c), filePath, body.name));
  });

  // POST /storage/*/copy, /storage/*/move { destination? }, and
  // /storage/*/thumbnail - endsWith branches on one wildcard route, because
  // Hono's "*" only matches at the end of a pattern, so "/storage/*/thumbnail"
  // wouldn't reliably match a nested path.
  app.post("/storage/*", async (c) => {
    const requestPath = new URL(c.req.url).pathname;
    if (requestPath.endsWith("/thumbnail")) return uploadThumbnail(c, requestPath);
    if (requestPath.endsWith("/rendition")) return uploadRendition(c, requestPath);
    const filePath = storageFilePath(requestPath, /\/(copy|move)$/);
    if (requestPath.endsWith("/copy")) return answer(c, await copyPath(tenantOf(c), filePath));
    if (!requestPath.endsWith("/move")) return c.notFound();
    // No body means move to root.
    const body = await c.req
      .json<{ destination?: unknown }>()
      .catch(() => ({}) as { destination?: unknown });
    return answer(c, await movePath(tenantOf(c), filePath, body.destination));
  });
}

// POST /storage/*/thumbnail { thumb } - a dashboard thumbnail the browser
// generated. Written straight into the transform cache under the key
// cdn/serve.ts looks up for this asset, which is the only way a dashboard
// preview renders at all: that path 404s dashboard segments rather than
// waking the container. Never metered: this cost is ours, not the account's.
async function uploadThumbnail(c: Ctx, requestPath: string): Promise<Response> {
  const filePath = storageKey(storageFilePath(requestPath, /\/thumbnail$/));
  if (isRefusal(filePath)) return badRequest(c, filePath.refused.message);
  const bucket = (await mediaOf(c));
  const tenantRoot = c.get("tenantRoot");
  const ext = extOf(filePath);
  const isImage = isTransformableImageExt(ext);
  if (!isImage && !isVideoExt(ext)) return badRequest(c, "Unsupported file type");
  if (!(await r2.existsOriginal(bucket, tenantRoot, filePath)))
    return notFound(c, "File not found");
  const blob = (await c.req.formData()).get("thumb");
  if (!(blob instanceof File)) return badRequest(c, 'Missing "thumb" thumbnail');
  if (blob.size === 0 || blob.size > THUMB_MAX_BLOB_BYTES)
    return badRequest(c, `Thumbnail must be under ${THUMB_MAX_BLOB_BYTES} bytes`);
  const fullPath = `${tenantRoot}/${filePath}`;
  await bucket.put(thumbnailCacheKey(fullPath, isImage), await blob.arrayBuffer(), {
    httpMetadata: { contentType: `image/${DASHBOARD_THUMB_FORMAT}` },
    customMetadata: { [ORIGINAL_PATH_METADATA]: encodeURIComponent(fullPath) },
  });
  return c.json({ success: true });
}

// The Videos playground's transforms and nothing else: its three widths, a
// trim, a container format. Anything wider is a real transform, the engine's.
const RENDITION_TOKEN = /^(w_(640|1280|1920)|so_\d{1,5}(\.\d)?|eo_\d{1,5}(\.\d)?|f_(mp4|webm))$/;
const RENDITION_MAX_BYTES = 100 * 1024 * 1024;

// POST /storage/*/rendition { segment, video } - a Videos playground rendition
// the browser encoded (Mediabunny), written into the transform cache under
// the key cdn/serve.ts and /video-status look up for that segment, so the
// URL serves it from R2 and the container is never woken. Same footing as
// /thumbnail: never metered, since no transform ran on our side.
// ponytail: every trim is its own key, so a file can hold many of these;
// count them per file if that is ever abused.
async function uploadRendition(c: Ctx, requestPath: string): Promise<Response> {
  const filePath = storageKey(storageFilePath(requestPath, /\/rendition$/));
  if (isRefusal(filePath)) return badRequest(c, filePath.refused.message);
  if (!isVideoExt(extOf(filePath))) return badRequest(c, "Unsupported file type");
  const form = await c.req.formData();
  const segment = form.get("segment");
  const video = form.get("video");
  if (typeof segment !== "string" || !segment.split(",").every((t) => RENDITION_TOKEN.test(t)))
    return badRequest(c, "Unsupported rendition");
  if (!(video instanceof File)) return badRequest(c, 'Missing "video" rendition');
  const format = determineOutputFormat(extOf(filePath), /(?:^|,)f_(\w+)/.exec(segment)?.[1]).format;
  if (video.type !== `video/${format}`) return badRequest(c, `The rendition must be ${format}`);
  const bucket = await mediaOf(c);
  const tenantRoot = c.get("tenantRoot");
  const original = await r2.getOriginalMetadata(bucket, tenantRoot, filePath);
  if (!original) return notFound(c, "File not found");
  // A rendition never outweighs its source by much; this caps what one upload can store.
  if (video.size === 0 || video.size > Math.min(RENDITION_MAX_BYTES, original.size * 2))
    return badRequest(c, "Rendition too large");
  const { filePath: fullPath, params } = resolveStatusTarget(tenantRoot, `${segment}/${filePath}`);
  const key = legacyCloudKey(fullPath, params);
  await bucket.put(key, await video.arrayBuffer(), {
    httpMetadata: { contentType: video.type },
    customMetadata: { [ORIGINAL_PATH_METADATA]: encodeURIComponent(fullPath) },
  });
  // Listed in the asset detail's Renditions, which no job row would reach.
  await recordBrowserRendition(bucket, `${tenantRoot}/${filePath}`, { segment, key, size: video.size, savedAt: Date.now() });
  return c.json({ success: true, size: video.size });
}
