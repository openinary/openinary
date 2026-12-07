// The Home's activity feed: who uploaded, deleted, made a folder, created a
// key, joined, connected a bucket. Recent entries only: past EVENTS_LIMIT the
// oldest go. Every write is best effort, an action never fails because its
// line in the feed could not be written.

import type { Context } from "hono";
import { logger, serializeError } from "@openinary/core";
import { type Database, getDatabase } from "shared";

import type { AuthVariables } from "../middleware/auth";

export const EVENTS_LIMIT = 200;

/**
 * Uploads by one actor to one folder within this window fold into one line,
 * named by its first file (target), the rest counted.
 */
const FOLD_MS = 10 * 60_000;

export type EventAction =
  | "upload"
  | "delete"
  | "rename"
  | "move"
  | "copy"
  | "folder.create"
  | "folder.delete"
  | "key.create"
  | "key.revoke"
  | "member.join"
  | "member.remove"
  | "bucket.connect"
  | "bucket.disconnect";

export type Actor = { id: string | null; name: string; kind: "user" | "key" | "app" | "system" };

/** What one feed line looks like on the wire. */
export type WorkspaceEvent = {
  id: number;
  /** Epoch ms. */
  t: number;
  actor: Actor;
  action: EventAction;
  target: string;
  count: number;
  bucket: string;
};

/**
 * Who did what a request did: the API key by name when one was used, the
 * signed-in person, or, after a presigned upload, the customer's own app.
 */
export function actorOf(c: Context): Actor {
  const ctx = c as unknown as Context<AuthVariables>;
  const key = ctx.get("apiKey");
  if (key) return { id: key.id, name: key.name || "An API key", kind: "key" };
  const user = ctx.get("user");
  if (user) return { id: user.id, name: user.name || user.email, kind: "user" };
  return { id: null, name: "Your app", kind: "app" };
}

/** The bucket a media app serves, from its URL prefix ("" or "/b/{id}"). */
export const bucketOfPrefix = (urlPrefix: string) => urlPrefix.replace(/^\/b\//, "");

const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

export async function recordEvent(
  event: { actor: Actor; action: EventAction; target: string; count?: number; bucket?: string },
  db?: Database,
  now = Date.now(),
): Promise<void> {
  try {
    const d = db ?? (await getDatabase());
    const count = event.count ?? 1;
    const bucket = event.bucket ?? "";
    await d.transaction().execute(async (trx) => {
      if (event.action === "upload") {
        const last = await trx
          .selectFrom("workspace_events")
          .select(["id", "t", "actor_id", "action", "target", "bucket_id"])
          .orderBy("id", "desc")
          .limit(1)
          .executeTakeFirst();
        if (
          last &&
          last.action === "upload" &&
          last.actor_id === event.actor.id &&
          dirOf(last.target) === dirOf(event.target) &&
          last.bucket_id === bucket &&
          now - Number(last.t) < FOLD_MS
        ) {
          await trx
            .updateTable("workspace_events")
            .set((eb) => ({ count: eb("count", "+", count), t: now }))
            .where("id", "=", last.id)
            .execute();
          return;
        }
      }
      const { id } = await trx
        .insertInto("workspace_events")
        .values({
          t: now,
          actor_id: event.actor.id,
          actor_name: event.actor.name.slice(0, 120),
          actor_kind: event.actor.kind,
          action: event.action,
          target: event.target.slice(0, 300),
          count,
          bucket_id: bucket,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      await trx
        .deleteFrom("workspace_events")
        .where("id", "<=", Number(id) - EVENTS_LIMIT)
        .execute();
    });
  } catch (error) {
    logger.error({ error: serializeError(error), action: event.action }, "Failed to record workspace event");
  }
}

/** Newest first. */
export async function recentEvents(limit: number, db?: Database): Promise<WorkspaceEvent[]> {
  const d = db ?? (await getDatabase());
  const rows = await d
    .selectFrom("workspace_events")
    .selectAll()
    .orderBy("id", "desc")
    .limit(Math.max(1, Math.min(limit, EVENTS_LIMIT)))
    .execute();
  return rows.map((r) => ({
    id: Number(r.id),
    t: Number(r.t),
    actor: { id: r.actor_id, name: r.actor_name, kind: r.actor_kind as Actor["kind"] },
    action: r.action as EventAction,
    target: r.target,
    count: Number(r.count),
    bucket: r.bucket_id,
  }));
}
