import type { Context, Next } from "hono";
import { logger, serializeError, transformOutcome } from "@openinary/core";

import { randomUUID } from "node:crypto";
import { activityLog } from "../config/activity";
import { actorOf, bucketOfPrefix, type EventAction, recordEvent } from "../utils/events";
import { type DeliveryMeta, isDashboardTraffic, isOpeningRange } from "../utils/activity-log";
import { clientIp } from "../utils/client-ip";
import type { AuthVariables } from "./auth";

/**
 * Writes a line to the delivery log once the response is known. Runs after the
 * route, so it records the status the caller actually received, and a failure
 * in here can never cost anyone their image.
 */
export function logDelivery(prefix: string, bucket = "") {
  return async (c: Context, next: Next) => {
    // For the log detail: set before the route builds its response, so the
    // caller sees the same id the dashboard shows.
    const rid = randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase();
    c.header("X-Request-Id", rid);
    const started = performance.now();
    await next();
    try {
      if (c.req.method !== "GET") return;
      // Still transcoding: nothing was delivered yet.
      if (c.res.status === 202) return;
      if (!isOpeningRange(c.req.header("Range"))) return;
      if (isDashboardTraffic(c.req.header("Cookie"))) return;

      const path = decodeURIComponent(c.req.path.slice(prefix.length + 1));
      if (!path) return;
      // Not awaited: the response is ready, and the write must neither delay
      // nor fail it.
      activityLog
        .recordDelivery(
          {
            p: path,
            s: c.res.status,
            bucket,
            transformed: transformOutcome(c) === "transformed",
            ...deliveryMeta(c, rid, started),
          },
          clientIp(c),
        )
        .catch((error) => {
          logger.error(
            { error: serializeError(error) },
            "Failed to record delivery",
          );
        });
    } catch (error) {
      logger.error(
        { error: serializeError(error) },
        "Failed to record delivery",
      );
    }
  };
}

const CACHE_WORDS: Record<string, DeliveryMeta["c"]> = { cache: "HIT", transformed: "MISS", original: "ORIGINAL" };

/** A log line's details: what was served and to whom (see DeliveryMeta). */
function deliveryMeta(c: Context, rid: string, started: number): DeliveryMeta {
  const outcome = transformOutcome(c);
  const length = Number(c.res.headers.get("Content-Length"));
  return {
    c: c.res.status >= 400 ? "NONE" : outcome ? CACHE_WORDS[outcome] : undefined,
    z: Number.isFinite(length) && length > 0 ? length : undefined,
    ms: Math.round(performance.now() - started),
    ua: c.req.header("User-Agent") || undefined,
    ref: c.req.header("Referer") || undefined,
    rid,
  };
}

/**
 * Notes the first upload that came from an app rather than from the
 * dashboard: an API key or a presigned signature, never the session cookie.
 * presignedOrApiKeyAuth sets `user` to null for a signature, and a session
 * sets `user` without an `apiKey`.
 */
export async function noteApiUpload(c: Context<AuthVariables>, next: Next) {
  await next();
  try {
    if (c.req.method !== "POST" || c.req.path !== "/upload" || !c.res.ok) return;
    if (c.get("apiKey") || !c.get("user")) await activityLog.markApiUpload();
  } catch (error) {
    logger.error({ error: serializeError(error) }, "Failed to note upload");
  }
}

/**
 * Writes the activity feed's line for a media change once it succeeded:
 * uploads, new folders, deletes, renames, moves and copies. Reads what
 * happened off the route's own JSON answer, so the routes stay as they are.
 * Never awaited by the response and never fails it.
 */
export function recordMediaEvents(urlPrefix: string) {
  const bucket = bucketOfPrefix(urlPrefix);
  return async (c: Context, next: Next) => {
    await next();
    const method = c.req.method;
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
    if (c.res.status < 200 || c.res.status >= 300) return;
    const path = c.req.path;
    const isUpload = method === "POST" && path === "/upload";
    const isFolder = method === "POST" && path === "/upload/createfolder";
    const isStorage = path.startsWith("/storage/") && !path.startsWith("/storage/stats") && !path.startsWith("/storage/cache");
    if (!isUpload && !isFolder && !isStorage) return;
    try {
      const body = (await c.res.clone().json().catch(() => null)) as Record<string, unknown> | null;
      const actor = actorOf(c);
      const record = (action: EventAction, target: string, count?: number) =>
        void recordEvent({ actor, action, target, count, bucket });
      if (isUpload) {
        const files = (Array.isArray(body?.files) ? body.files : []) as { path?: string; url?: string }[];
        // A presigned upload the root passed on to its bucket: that bucket's
        // app writes the line, with its own prefix on the URLs.
        if (!files.length || !files[0].url?.startsWith(`${urlPrefix}/t/`)) return;
        // The first file names the line; more fold into its count.
        record("upload", files[0].path ?? "", files.length);
      } else if (isFolder) {
        if (typeof body?.folder === "string") record("folder.create", body.folder);
      } else {
        const filePath = safeDecode(path.slice("/storage/".length));
        if (method === "DELETE") record("delete", filePath);
        else if (method === "PATCH" && typeof body?.path === "string") record("rename", body.path);
        else if (method === "POST" && typeof body?.path === "string") {
          record(path.endsWith("/copy") ? "copy" : "move", body.path);
        }
      }
    } catch (error) {
      logger.error({ error: serializeError(error) }, "Failed to record media event");
    }
  };
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
