import { type Context, Hono } from "hono";
import {
  type RouteDeps,
  derivativeCachePath,
  existsInCache,
  logger,
  serializeError,
  pathBelowMount,
} from "@openinary/core";
import {
  VIDEO_SIZE_NOT_FOUND,
  VIDEO_STATUS_CACHED,
  VIDEO_STATUS_NO_JOB,
  videoStatusBody,
} from "@openinary/core/eta";
import { stat } from "fs/promises";
import { deliveryTarget } from "@openinary/core/url";

export function createVideoStatusRoute(deps: RouteDeps) {
  const { storage, queue: videoJobQueue, paths } = deps;
  const videoStatus = new Hono();

  /**
   * GET /video-status/{path}/size: the transformed video's size. Dispatched
   * from "/*" below: a "/*\/size" route only matched a path one segment deep,
   * so "/w_640/clip.mp4/size" fell through to the status of "clip.mp4/size".
   */
  async function sizeResponse(c: Context) {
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

    return c.json(VIDEO_SIZE_NOT_FOUND, 404);
  }

  /** GET /video-status/{path}: where the transform's job stands. */
  videoStatus.get("/*", async (c) => {
    if (c.req.path.endsWith("/size")) return sizeResponse(c);
    const { filePath, params } = deliveryTarget(pathBelowMount(c));

    const job = await videoJobQueue.getJobByPath(filePath, params);

    if (!job) {
      if (await existsInCache(derivativeCachePath(paths.cache, filePath, params))) {
        return c.json(VIDEO_STATUS_CACHED);
      }

      if (storage) {
        try {
          const existsInCloud = await storage.exists(filePath, params);
          if (existsInCloud) {
            return c.json(VIDEO_STATUS_CACHED);
          }
        } catch (error) {
          logger.warn(
            { error: serializeError(error), filePath },
            "Failed to check cloud storage for video status",
          );
        }
      }

      return c.json(VIDEO_STATUS_NO_JOB, 404);
    }

    const estimate =
      job.status === "pending" || job.status === "processing"
        ? await videoJobQueue.estimate(filePath, params)
        : null;
    return c.json(videoStatusBody(job, estimate));
  });

  return videoStatus;
}
