import { Hono } from "hono";
import { type RouteDeps, logger, originalChanged, pathBelowMount } from "@openinary/core";

export function createInvalidateRoute(deps: RouteDeps) {
  const { storage, paths } = deps;
  const invalidateRoute = new Hono();

  /**
   * DELETE /invalidate/{path}: drops every derivative of one original, local
   * and in the bucket, so the next request renders it again.
   */
  invalidateRoute.delete("/*", async (c) => {
    const filePath = pathBelowMount(c).replace(/^\/+/, "").replace(/\/+$/, "");
    if (!filePath) {
      return c.json({ error: "Bad request", message: "File path is required" }, 400);
    }

    const { localCacheFilesDeleted, cloudCacheFilesDeleted, errors } = await originalChanged(
      storage,
      paths.cache,
      filePath,
      { derivatives: true },
    );
    logger.info(
      { filePath, localCacheFilesDeleted, cloudCacheFilesDeleted, errorCount: errors.length },
      "Cache invalidation completed",
    );

    if (errors.length > 0) {
      return c.json({
        success: false,
        message: "Cache invalidation completed with some errors",
        details: { localCacheFilesDeleted, cloudCacheFilesDeleted, errors },
      });
    }
    return c.json({
      success: true,
      message: "Cache invalidated successfully",
      details: { localCacheFilesDeleted, cloudCacheFilesDeleted },
    });
  });

  return invalidateRoute;
}
