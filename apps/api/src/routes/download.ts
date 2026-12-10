import { Hono } from "hono";
import { type RouteDeps, logger, serializeError, pathBelowMount } from "@openinary/core";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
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
      let body: ReadableStream<Uint8Array>;
      let size: number | undefined;

      if (storage) {
        try {
          const original = await storage.downloadOriginalStream(filePath);
          body = original.stream;
          size = original.contentLength;
        } catch {
          return c.text("File not found", 404);
        }
      } else {
        const localPath = path.join(paths.public, filePath);
        const stats = await stat(localPath).catch(() => null);
        if (!stats || stats.isDirectory()) {
          return c.text("File not found", 404);
        }
        body = Readable.toWeb(createReadStream(localPath)) as ReadableStream<Uint8Array>;
        size = stats.size;
      }

      c.header("Content-Type", contentTypeForExt(extOf(filename)));
      c.header(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(filename)}"`,
      );
      if (size !== undefined) c.header("Content-Length", size.toString());
      c.header("Cache-Control", "private, no-store");
      return c.body(body);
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
