// The Home's activity feed: who uploaded, deleted, made a folder, created a
// key, joined, connected a bucket. Recent entries only (EVENTS_LIMIT per
// account). Every write is best effort and runs past the response: an action
// never fails or waits because of its line in the feed.

import { randomUUID } from "node:crypto";
import { and, desc, eq, lt } from "drizzle-orm";
import { db } from "../../shared/db/index.js";
import { oauthClient } from "../../shared/db/schema/auth.js";
import { workspaceEvent } from "../../shared/db/schema/workspace-event.js";
import { auth } from "./auth.js";
import { apiKeyFrom } from "./identity.js";

export const EVENTS_LIMIT = 200;
/** Uploads by one actor to one folder within this window fold into one line. */
const FOLD_MS = 10 * 60_000;

export type EventAction =
  | "upload"
  | "delete"
  | "rename"
  | "move"
  | "copy"
  | "folder.create"
  | "key.create"
  | "key.revoke"
  | "member.join"
  | "bucket.create"
  | "bucket.connect";

export type Actor = {
  id: string | null;
  name: string;
  kind: "user" | "agent" | "key" | "app";
};

/** The signed-in person, for changes made through oRPC. */
export const userActor = (user: { id: string; name: string; email: string }): Actor => ({
  id: user.id,
  name: user.name || user.email,
  kind: "user",
});

const looksLikeJwt = (token: string) => /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token);

/**
 * Who made a request that already succeeded: an agent (its OAuth client's
 * name), an API key, the signed-in person, or else the customer's own app
 * (a presigned upload). The credential was verified by the route; this only
 * reads who it names.
 */
export async function actorOfRequest(request: Request): Promise<Actor> {
  const key = apiKeyFrom(request.headers);
  if (key && looksLikeJwt(key)) {
    try {
      const payload = JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      const clientId = typeof payload.azp === "string" ? payload.azp : null;
      const [client] = clientId
        ? await db
            .select({ name: oauthClient.name })
            .from(oauthClient)
            .where(eq(oauthClient.clientId, clientId))
            .limit(1)
        : [];
      return { id: clientId, name: client?.name || "An agent", kind: "agent" };
    } catch {
      return { id: null, name: "An agent", kind: "agent" };
    }
  }
  if (key) return { id: null, name: "An API key", kind: "key" };
  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);
  if (session?.user) {
    return { id: session.user.id, name: session.user.name || session.user.email, kind: "user" };
  }
  return { id: null, name: "Your app", kind: "app" };
}

const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

export async function recordEvent(
  accountId: string,
  event: { actor: Actor; action: EventAction; target: string; count?: number; bucketId?: string },
  now = Date.now(),
): Promise<void> {
  try {
    const count = event.count ?? 1;
    const bucketId = event.bucketId ?? "";
    if (event.action === "upload") {
      const [last] = await db
        .select()
        .from(workspaceEvent)
        .where(eq(workspaceEvent.accountId, accountId))
        .orderBy(desc(workspaceEvent.t))
        .limit(1);
      if (
        last &&
        last.action === "upload" &&
        last.actorId === event.actor.id &&
        last.actorKind === event.actor.kind &&
        dirOf(last.target) === dirOf(event.target) &&
        last.bucketId === bucketId &&
        now - last.t < FOLD_MS
      ) {
        await db
          .update(workspaceEvent)
          .set({ count: last.count + count, t: now })
          .where(eq(workspaceEvent.id, last.id));
        return;
      }
    }
    await db.insert(workspaceEvent).values({
      id: randomUUID(),
      accountId,
      t: now,
      actorId: event.actor.id,
      actorName: event.actor.name.slice(0, 120),
      actorKind: event.actor.kind,
      action: event.action,
      target: event.target.slice(0, 300),
      count,
      bucketId,
    });
    // ponytail: pruned on one write in 20, keeping the newest EVENTS_LIMIT
    // per account; a feed never reads further back than that.
    if (Math.random() < 0.05) {
      const [cut] = await db
        .select({ t: workspaceEvent.t })
        .from(workspaceEvent)
        .where(eq(workspaceEvent.accountId, accountId))
        .orderBy(desc(workspaceEvent.t))
        .offset(EVENTS_LIMIT)
        .limit(1);
      if (cut) {
        await db
          .delete(workspaceEvent)
          .where(and(eq(workspaceEvent.accountId, accountId), lt(workspaceEvent.t, cut.t)));
      }
    }
  } catch (error) {
    console.error("%s", `Failed to record ${event.action} event`, error);
  }
}

/** The account's feed, newest first. */
export async function recentEvents(accountId: string, limit: number) {
  const rows = await db
    .select()
    .from(workspaceEvent)
    .where(eq(workspaceEvent.accountId, accountId))
    .orderBy(desc(workspaceEvent.t))
    .limit(Math.max(1, Math.min(limit, EVENTS_LIMIT)));
  return rows.map((r) => ({
    id: r.id,
    t: r.t,
    actor: { id: r.actorId, name: r.actorName, kind: r.actorKind as Actor["kind"] },
    action: r.action as EventAction,
    target: r.target,
    count: r.count,
    bucket: r.bucketId,
  }));
}
