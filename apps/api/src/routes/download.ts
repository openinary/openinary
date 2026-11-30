import { Hono } from "hono";
import { type RouteDeps, logger, serializeError, pathBelowMount } from "@openinary/core";
import fs from "fs";
import path from "path";
import { contentTypeForExt, extOf } from "@openinary/core/url";

export function createDownloadRoute(deps: RouteDeps) {
  const { storage, paths } = deps;
  const download = new Hono();

  /**
   * GET /download/:path
   * Serves the original stored file as an attachment (no transformation applied).
   * Public route, consistent with /t/* which is also public.
   */
  download.get("/*", async (c) => {
    const filePath = pathBelowMount(c);

    if (!filePath) {
      return c.text("File path is required", 400);
    }

    const filename = path.basename(filePath);

    try {
      let buffer: Buffer;

      if (storage) {
        try {
          buffer = await storage.downloadOriginal(filePath);
        } catch {
          return c.text("File not found", 404);
        }
      } else {
        const localPath = path.join(paths.public, filePath);
        if (!fs.existsSync(localPath) || fs.statSync(localPath).isDirectory()) {
          return c.text("File not found", 404);
        }
        buffer = fs.readFileSync(localPath);
      }

      c.header("Content-Type", contentTypeForExt(extOf(filename)));
      c.header(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(filename)}"`,
      );
      c.header("Content-Length", buffer.length.toString());
      c.header("Cache-Control", "private, no-store");
      return c.body(new Uint8Array(buffer));
    } catch (error) {
      logger.error(
        { error: serializeError(error), filePath },
        "Download failed",
      );
      return c.text("Internal server error", 500);
    }
  });

  return download;
}
