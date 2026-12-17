import { Hono } from "hono";
import { compress } from "hono/compress";
import { mediaActionFor } from "shared";
import { createTransformRoute, type RouteDeps } from "@openinary/core";
import { createAuthenticatedRoute } from "./routes/authenticated";
import { createDownloadRoute } from "./routes/download";
import { createDownloadFolderRoute } from "./routes/download-folder";
import { createDownloadZipRoute } from "./routes/download-zip";
import { createInvalidateRoute } from "./routes/invalidate";
import { createQueueRoute } from "./routes/queue";
import { createQueueEventsRoute } from "./routes/queue-events";
import { createStorageRoute } from "./routes/storage";
import { createUploadRoute } from "./routes/upload";
import { createVideoStatusRoute } from "./routes/video-status";
import type { ForwardPresigned } from "./middleware/presigned-upload-auth";
import { logDelivery, noteApiUpload, recordMediaEvents } from "./middleware/activity";
import { measureDelivery } from "./middleware/metrics";
import { apiKeyAuth, requirePermission } from "./middleware/auth";
import { publicRateLimit } from "./middleware/rate-limit";

/** RouteDeps plus what only self-hosted's routes read. */
export type MediaDeps = RouteDeps & {
  /** Signs /authenticated URLs and presigned uploads; those answer 500 without it. */
  apiSecret?: string;
};

/**
 * Every route that reads or writes one bucket's media, built over that
 * bucket's storage and queue. The default bucket's app answers at the root;
 * every bucket's also answers under /b/{id} (see index.ts). `urlPrefix` is
 * prepended to the URLs its responses hand back ("" or "/b/{id}").
 */
export function createMediaApp(
  deps: MediaDeps,
  urlPrefix = "",
  forwardPresigned?: ForwardPresigned,
) {
  const transform = createTransformRoute(deps, urlPrefix);
  const authenticated = createAuthenticatedRoute(deps, urlPrefix);
  const upload = createUploadRoute(deps, urlPrefix, forwardPresigned);
  const storageRoute = createStorageRoute(deps);
  const download = createDownloadRoute(deps);
  const downloadFolder = createDownloadFolderRoute(deps);
  const downloadZip = createDownloadZipRoute(deps);
  const videoStatus = createVideoStatusRoute(deps);
  const queueEvents = createQueueEventsRoute(deps);
  const queue = createQueueRoute(deps);
  const invalidateRoute = createInvalidateRoute(deps);

  const app = new Hono();
  // Deliveries are counted per bucket: "" for the env/local default.
  const bucket = urlPrefix.replace(/^\/b\//, "");
  app.use("*", recordMediaEvents(urlPrefix));
  app.use("*", async (c, next) => {
    await next();
    if (c.req.method === "HEAD") await c.res.body?.cancel();
  });

  app.use("/video-status", publicRateLimit);
  app.use("/video-status/*", publicRateLimit);
  app.route("/video-status", videoStatus);

  app.use("/t", publicRateLimit);
  app.use("/t/*", measureDelivery("t"));
  app.use("/t/*", publicRateLimit);
  app.use("/t/*", logDelivery("/t", bucket));
  app.route("/t", transform);

  app.use("/download", publicRateLimit);
  app.use("/download/*", publicRateLimit);
  app.route("/download", download);

  app.use("/download-folder", publicRateLimit);
  app.use("/download-folder/*", publicRateLimit);
  app.route("/download-folder", downloadFolder);

  // Public too: the URL's signature is the authorization.
  app.use("/authenticated", publicRateLimit);
  app.use("/authenticated/*", measureDelivery("authenticated"));
  app.use("/authenticated/*", publicRateLimit);
  app.use("/authenticated/*", logDelivery("/authenticated", bucket));
  app.route("/authenticated", authenticated);

  // Registered before the protected /queue/* so it stays public.
  app.use("/queue/events", publicRateLimit);
  app.use("/queue/events/*", publicRateLimit);
  app.route("/queue/events", queueEvents);

  // POST /upload accepts either a real API key/session, or a short-lived
  // presigned signature minted by POST /upload/sign, so it gets its own
  // auth handling (see presignedOrApiKeyAuth) plus public rate limiting,
  // while the other /upload/* subroutes stay strictly API-key protected.
  // Each route checks its role after authenticating; POST /upload does so in
  // the upload route, after its own auth.
  const mediaWrite = requirePermission("media:write");
  const mediaRead = requirePermission("media:read");
  app.use("/upload", publicRateLimit);
  app.use("/upload", noteApiUpload);
  app.use("/upload/sign", apiKeyAuth, mediaWrite);
  app.use("/upload/createfolder", apiKeyAuth, mediaWrite);
  app.route("/upload", upload);

  // Compression scoped to /storage (large JSON listings); not global because
  // /queue/events streams SSE and /t/* serves already-compressed media
  app.use("/storage/*", compress());
  app.use("/storage/*", apiKeyAuth);
  app.use("/storage/*", requirePermission((c) => mediaActionFor(c.req.method)));
  app.route("/storage", storageRoute);

  // A POST, but it only reads.
  app.use("/download-zip", apiKeyAuth, mediaRead);
  app.use("/download-zip/*", apiKeyAuth, mediaRead);
  app.route("/download-zip", downloadZip);

  app.use("/invalidate/*", apiKeyAuth, mediaWrite);
  app.route("/invalidate", invalidateRoute);

  app.use("/queue/*", apiKeyAuth);
  app.use(
    "/queue/*",
    requirePermission((c) =>
      mediaActionFor(c.req.method) === "media:read" ? "media:read" : "queue:manage",
    ),
  );
  app.route("/queue", queue);

  return app;
}
