// /upload: originals into a bucket, from the dashboard, an API key, or a
// customer's own site holding a presigned token.

import {
  isVideoExt,
  extOf,
  stripUrlHostile,
  validateUploadContent,
  validateUploadFileType,
} from "@openinary/core/url";
import { captureEvent } from "../lib/analytics.js";
import { checkFeature, megabytes, quotaError } from "../lib/billing.js";
import { meterFor } from "../lib/meter.js";
import { cdnFilePath } from "../cdn/path.js";
import { forgetReplaced } from "../assets.js";
import { recordDuration } from "../media-duration.js";
import * as r2 from "../r2-storage.js";
import { createFolder, isRefusal, normalizeFolder, signUpload } from "../media-ops.js";
import { verifyUploadToken } from "../upload-token.js";
import { parseDuration } from "../video-duration.js";
import { apiKeyFrom } from "../lib/identity.js";
import {
  type App,
  type Ctx,
  applySessionTenant,
  isExternal,
  mediaOf,
  meterStorage,
  recordRequestEvent,
  refuseReadOnly,
  setTenant,
  tenantOf,
} from "./tenant.js";

/**
 * The name a file is stored under. Multipart filenames are attacker-controlled:
 * R2 keys are opaque, so a name like "../../other-user/x.png" doesn't
 * traverse, it just writes a key outside the folder the caller was authorized
 * for - and with presigned tokens that caller is an arbitrary end-user of a
 * customer's site. Real browsers only ever put a basename here, so this drops
 * nothing legitimate.
 */
function storedName(file: File): string {
  return stripUrlHostile(file.name.split(/[/\\]/).pop() || "").normalize("NFC");
}

export function uploadRoutes(app: App): void {
  /**
   * Mints a presigned upload token for @openinary/file-uploader. Called by the
   * customer's *backend* with its API key, never from a browser - that's the
   * whole point: the API key stays server-side and only this short-lived,
   * tenant-scoped token reaches the page.
   */
  app.post("/upload/sign", async (c) => {
    const body = await c.req
      .json<{ folder?: unknown; expiresIn?: unknown }>()
      .catch(() => ({}) as Record<string, never>);
    return answer(c, signUpload(tenantOf(c), body.folder, body.expiresIn));
  });

  app.post("/upload", async (c) => {
    const formData = await c.req.formData();

    // Two ways in. A presigned token names its own tenant *and* folder, so
    // neither is read from the request - a token minted for one bucket/folder
    // can't be replayed against another by editing the form fields.
    const signature = formData.get("signature");
    const token =
      typeof signature === "string" ? verifyUploadToken(signature) : null;
    if (token) {
      setTenant(c, token.userId, token.bucketId, {});
      // The Get started checklist's "your app uploaded" signal. Only reachable
      // on this branch: the session path below is the dashboard's own
      // uploader, which proves nothing about an integration. A failure here
      // costs a checkbox, never the upload.
      c.executionCtx.waitUntil(
        meterFor(c.env.USAGE_METER, token.userId)
          .markApiUpload()
          .then(async (first) => {
            if (first) await captureEvent("first_app_upload", token.userId);
          })
          .catch((error) =>
            console.error("%s", `Failed to mark API upload for ${token.userId}`, error),
          ),
      );
    } else if (typeof signature === "string") {
      // Distinguish "bad/expired token" from "no token at all" - the component
      // retries after re-signing, and a generic 401 gives it nothing to act on.
      return c.json(
        { success: false, error: "Invalid or expired upload signature" },
        401,
      );
    } else if (!(await applySessionTenant(c))) {
      return c.json({ success: false, error: "Unauthorized" }, 401);
    } else {
      const refused = refuseReadOnly(c);
      if (refused) return refused;
    }

    const destFolder = normalizeFolder(token ? token.folder : formData.get("folder"));
    if (destFolder === null)
      return c.json({ success: false, error: "Invalid folder" }, 400);
    const files = formData
      .getAll("files")
      .filter((f): f is File => f instanceof File);
    if (files.length === 0)
      return c.json({ success: false, error: "No files uploaded" }, 400);
    // Core's upload whitelist: rejects svg (stored-XSS vector when served
    // inline) and anything the transform pipeline can't decode. The
    // "application/octet-stream" fallback mirrors what uploadOriginal stores
    // below - it's also how browsers hand over extension-only types like .psd.
    for (const file of files) {
      const fileName = storedName(file);
      if (!fileName || fileName === "." || fileName === "..") {
        return c.json({ success: false, error: "Invalid file name" }, 400);
      }
      if (!validateUploadFileType(file.name, file.type || "application/octet-stream")) {
        return c.json(
          { success: false, error: `Unsupported file type: ${file.name}` },
          400,
        );
      }
      // Name and MIME are client-chosen; the bytes are not.
      const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
      if (!validateUploadContent(file.name, head)) {
        return c.json(
          { success: false, error: `File content does not match its type: ${file.name}` },
          400,
        );
      }
    }
    const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
    const userId = c.get("userId");
    const customerData = c.get("customerData");
    // An external bucket's storage is the customer's, so no storage quota.
    if (
      !(await isExternal(c)) &&
      !(await checkFeature(userId, "storage_mb", megabytes(totalBytes), customerData))
    ) {
      return c.json(
        {
          success: false,
          ...(await quotaError(userId, "storage_mb", customerData)),
        },
        402,
      );
    }
    try {
      const tenantRoot = c.get("tenantRoot");
      const uploaded: {
        path: string;
        name: string;
        filename: string;
        size: number;
        url: string;
      }[] = [];
      let replacedBytes = 0;
      for (const file of files) {
        const fileName = storedName(file);
        const filePath = destFolder ? `${destFolder}/${fileName}` : fileName;
        const ext = extOf(fileName);
        // Parsed before the upload so a slow/failed R2 write can't leave a
        // stale duration row; slice()/arrayBuffer() don't touch file.stream().
        const seconds = isVideoExt(ext) ? await parseDuration(file, ext) : null;
        const bucket = await mediaOf(c);
        // Same path overwrites: bill only the difference, drop the old variants.
        const previous = await r2.getOriginalMetadata(bucket, tenantRoot, filePath);
        await r2.uploadOriginal(
          bucket,
          tenantRoot,
          filePath,
          // The File, not its stream: an S3 PUT needs the length up front.
          file,
          file.type || "application/octet-stream",
        );
        if (seconds != null) await recordDuration(`${tenantRoot}/${filePath}`, seconds);
        if (previous) {
          replacedBytes += previous.size;
          forgetReplaced(bucket, `${tenantRoot}/${filePath}`, (p) => c.executionCtx.waitUntil(p));
        }
        // `url` is echoed rather than rebuilt client-side: self-host serves
        // transforms at /t/{path}, cloud at /b/{bucketId}/t/{path}, and letting
        // the server name the delivery prefix is what keeps one component
        // working against both.
        uploaded.push({
          path: filePath,
          name: fileName,
          filename: fileName,
          size: file.size,
          url: cdnFilePath(c.get("bucketId"), filePath),
        });
      }
      // Only the bytes the customer actually uploaded. The transform variants
      // the container writes under the cache prefix are real cost to us too
      // (roughly +40% on top of originals), but deliberately NOT metered: that
      // cache is our optimisation, and its size is a function of how many
      // variants we choose to keep. It is priced into the per-GB rate instead
      // (the storage_mb overage in the Autumn catalog). Deleting a file purges
      // its variants too, so this overhead stays bounded by real data.
      meterStorage(c, totalBytes - replacedBytes);
      // Funnel step "first asset uploaded". Server-side so dashboard uploads,
      // API-key uploads and presigned-token uploads all count, under the
      // account owner's user id.
      c.executionCtx.waitUntil(
        captureEvent("asset_uploaded", userId, {
          files: uploaded.length,
          total_mb: megabytes(totalBytes),
          via: token ? "presigned" : apiKeyFrom(c.req.raw.headers) ? "api_key" : "dashboard",
        }),
      );
      // The feed's line, named by the first file; more fold into its count.
      if (uploaded.length) recordRequestEvent(c, "upload", uploaded[0].path, uploaded.length);
      return c.json({ success: true, files: uploaded });
    } catch (error) {
      return c.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Upload failed",
        },
        500,
      );
    }
  });

  app.post("/upload/createfolder", async (c) => {
    const folder = (await c.req.formData()).get("folder");
    try {
      return answer(c, await createFolder(tenantOf(c), folder));
    } catch (error) {
      return c.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Failed to create folder",
        },
        500,
      );
    }
  });
}

/** A media-ops outcome in the { success, error } shape the uploader reads. */
function answer(c: Ctx, outcome: object): Response {
  if (!isRefusal(outcome)) return c.json(outcome);
  return c.json({ success: false, error: outcome.refused.message }, outcome.refused.status);
}
