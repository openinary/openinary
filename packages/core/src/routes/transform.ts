import { Hono } from "hono";
import { TransformService } from "../services/transform.service";
import type { RouteDeps } from "../config/deps";
import { pathBelowMount, remoteSourceUrl, respond } from "./delivery";
import { splitTransformPath } from "../url/grammar";
import logger, { serializeError } from "../utils/logger";

/** `urlPrefix`: where the app mounts this bucket's routes, see TransformService. */
export function createTransformRoute(deps: RouteDeps, urlPrefix = "") {
  const transformService = new TransformService(deps.storage, deps.queue, deps.paths, urlPrefix);
  const t = new Hono();

  t.get("/*", async (c) => {
    const path = pathBelowMount(c);
    try {
      const result = await transformService.transform({
        ...splitTransformPath(path),
        userAgent: c.req.header("User-Agent") ?? "",
        acceptHeader: c.req.header("Accept"),
        sourceUrl: remoteSourceUrl(c, deps.allowRemoteSource ?? false),
        range: c.req.header("Range"),
      });
      return respond(c, result, path);
    } catch (error) {
      logger.error({ error: serializeError(error), path }, "Transform route error");
      return c.text("Internal server error", 500);
    }
  });

  return t;
}
