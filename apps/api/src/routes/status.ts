import { Hono } from "hono";
import {
  type RouteDeps,
  derivativeCachePath,
  existsInCache,
  logger,
  serializeError,
  pathBelowMount,
} from "@openinary/core";
import {
  MEDIA_SIZE_NOT_FOUND,
  MEDIA_STATUS_CACHED,
  MEDIA_STATUS_NO_JOB,
  VIDEO_SIZE_NOT_FOUND,
  VIDEO_STATUS_NO_JOB,
  statusSuccessorPath,
  videoStatusBody,
  videoStatusDeprecationHeaders,
} from "@openinary/core/eta";
import { stat } from "fs/promises";
import { deliveryTarget } from "@openinary/core/url";

/**
 * GET /status/{transformations}/{path}: where a transformation stands, image
 * or video. A video has a job; an image transform has none, so it reads
 * "completed" once cached and "not_found" before. Same answers on the Cloud
 * (apps/cloud/server/worker/routes/video.ts).
 *
 * `legacy` serves the deprecated /video-status mount: the same lookups, its
 * historical 404 wording, and Deprecation + Link headers on every answer.
 */
export function createStatusRoute(deps: RouteDeps, { legacy = false } = {}) {
  const { storage, queue: videoJobQueue, paths } = deps;
  const videoStatus = new Hono();
  const noJob = legacy ? VIDEO_STATUS_NO_JOB : MEDIA_STATUS_NO_JOB;
  const sizeNotFound = legacy ? VIDEO_SIZE_NOT_FOUND : MEDIA_SIZE_NOT_FOUND;

  if (legacy) {
    videoStatus.use("*", async (c, next) => {
      await next();
      const url = new URL(c.req.url);
      for (const [name, value] of Object.entries(
        videoStatusDeprecationHeaders(statusSuccessorPath(url.pathname)),
      )) {
        c.res.headers.set(name, value);
      }
    });
  }

  /** GET /status/{path}/size: the transformed file's size. Before "/*". */
  videoStatus.get("/*/size", async (c) => {
    const path = c.req.path;
    const { filePath, params } = deliveryTarget(pathBelowMount(c).replace(/\/size$/, ""));

    const job = await videoJobQueue.getJobByPath(filePath, params);
    const cachePath = job?.cache_path ?? derivativeCachePath(paths.cache, filePath, params);

    logger.debug(
      {
        requestPath: path,
        filePath,
        params: JSON.stringify(params),
        jobStatus: job?.status,
        jobId: job?.id,
      },
      "Fetching optimized video size",
    );

    if (storage) {
      try {
        const existsInCloud = await storage.exists(filePath, params);
        if (existsInCloud) {
          const metadata = await storage.getOptimizedMetadata(filePath, params);
          if (metadata) {
            logger.debug(
              {
                filePath,
                size: metadata.size,
                source: "cloud_storage",
              },
              "Got optimized size from cloud storage",
            );
            return c.json({
              size: metadata.size,
              status: "ready",
            });
          } else {
            logger.warn(
              { filePath },
              "Optimized video exists in cloud but metadata unavailable",
            );
          }
        }
      } catch (error) {
        logger.error(
          { error: serializeError(error), filePath },
          "Failed to get optimized size from cloud storage",
        );
      }
    }

    const existsLocally = await existsInCache(cachePath);

    logger.debug(
      {
        cachePath,
        existsLocally,
        jobStatus: job?.status,
        jobCompleted: job?.status === "completed",
      },
      "Local cache check result",
    );

    // saveToCache writes atomically, so a cache file that exists is complete.
    if (existsLocally || job?.status === "completed") {
      try {
        const stats = await stat(cachePath);
        return c.json({ size: stats.size, status: "ready" });
      } catch (error) {
        logger.error(
          { error: serializeError(error), cachePath, jobStatus: job?.status },
          "Failed to get cache file stats",
        );
        if (job?.status === "completed") {
          return c.json(
            {
              error: "Cache file exists but cannot be read",
              status: "error",
            },
            500,
          );
        }
      }
    }

    return c.json(sizeNotFound, 404);
  });

  /** GET /status/{path}: where the transform stands. */
  videoStatus.get("/*", async (c) => {
    const { filePath, params } = deliveryTarget(pathBelowMount(c));

    const job = await videoJobQueue.getJobByPath(filePath, params);

    if (!job) {
      if (await existsInCache(derivativeCachePath(paths.cache, filePath, params))) {
        return c.json(MEDIA_STATUS_CACHED);
      }

      if (storage) {
        try {
          const existsInCloud = await storage.exists(filePath, params);
          if (existsInCloud) {
            return c.json(MEDIA_STATUS_CACHED);
          }
        } catch (error) {
          logger.warn(
            { error: serializeError(error), filePath },
            "Failed to check cloud storage for transform status",
          );
        }
      }

      return c.json(noJob, 404);
    }

    const estimate =
      job.status === "pending" || job.status === "processing"
        ? await videoJobQueue.estimate(filePath, params)
        : null;
    return c.json(videoStatusBody(job, estimate));
  });

  return videoStatus;
}

/** The deprecated /video-status mount: see createStatusRoute's `legacy`. */
export function createVideoStatusRoute(deps: RouteDeps) {
  return createStatusRoute(deps, { legacy: true });
}
