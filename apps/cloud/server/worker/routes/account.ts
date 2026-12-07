// Settings > Profile and General on REST, because they need the real R2
// binding the oRPC routers don't type: a person's avatar, the workspace's
// logo, and deleting the workspace (lib/teardown.ts does the sweeping).
//
// Images live in the media bucket under account-images/{userId}/, outside
// every tenant root, and are served by GET /account-images/* below. The
// account's teardown sweeps that prefix with the rest.

import { eq } from "drizzle-orm";
import { db } from "../../shared/db/index.js";
import { organization } from "../../shared/db/schema/auth.js";
import { can } from "../../shared/permissions.js";
import { AUTH_URL } from "../config.js";
import { auth, loadAuth } from "../lib/auth.js";
import { identityOfSession } from "../lib/identity.js";
import { accountImagesRootFor, deleteAccountEverywhere } from "../lib/teardown.js";
import { ensureOrg, orgOf } from "../rpc/team.js";
import type { App, Ctx } from "./tenant.js";

/** What the dashboard sends: a small square it already resized (squareImage). */
const IMAGE_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
};
const IMAGE_MAX = 512 * 1024;
const ROUTE = "/account-images/";

async function signedIn(c: Ctx) {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  return session?.user ? session : null;
}

/** The image in the request body, or a response saying what's wrong with it. */
async function readImage(c: Ctx): Promise<{ bytes: ArrayBuffer; type: string } | Response> {
  const type = (c.req.header("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES[type])
    return c.json({ error: "Bad request", message: "Send a PNG, JPEG, WebP or GIF image." }, 400);
  const bytes = await c.req.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > IMAGE_MAX)
    return c.json({ error: "Bad request", message: "The image must be under 512 KB." }, 400);
  return { bytes, type };
}

/** Stores one image under the owner's prefix and returns its public URL. */
async function store(c: Ctx, ownerId: string, kind: "avatar" | "logo", image: { bytes: ArrayBuffer; type: string }) {
  // A new name per upload, so browsers and the CDN never show the old one.
  const key = `${accountImagesRootFor(ownerId)}${kind}-${crypto.randomUUID()}.${IMAGE_TYPES[image.type]}`;
  await c.env.MEDIA_BUCKET.put(key, image.bytes, {
    httpMetadata: { contentType: image.type, cacheControl: "public, max-age=31536000, immutable" },
  });
  const origin = AUTH_URL || new URL(c.req.url).origin;
  return `${origin}/${key}`;
}

/** Drops an image this route stored, once nothing points at it. Anything else (a Google picture) is left alone. */
async function forget(c: Ctx, url: string | null | undefined, ownerId: string) {
  if (!url) return;
  const key = url.slice(url.indexOf(ROUTE) + 1);
  if (url.includes(ROUTE) && key.startsWith(accountImagesRootFor(ownerId)))
    await c.env.MEDIA_BUCKET.delete(key).catch(() => {});
}

export function accountRoutes(app: App): void {
  app.get(`${ROUTE}*`, async (c) => {
    const key = new URL(c.req.url).pathname.slice(1);
    if (key.includes("..")) return c.notFound();
    const object = await c.env.MEDIA_BUCKET.get(key);
    if (!object) return c.notFound();
    return new Response(object.body, {
      headers: {
        "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

  /** Settings > Profile: the signed-in person's own picture. */
  app.post("/api/account/avatar", async (c) => {
    const session = await signedIn(c);
    if (!session) return c.json({ error: "Unauthorized" }, 401);
    const image = await readImage(c);
    if (image instanceof Response) return image;
    const url = await store(c, session.user.id, "avatar", image);
    await auth.api.updateUser({ headers: c.req.raw.headers, body: { image: url } });
    await forget(c, session.user.image, session.user.id);
    return c.json({ image: url });
  });

  app.post("/api/account/avatar/remove", async (c) => {
    const session = await signedIn(c);
    if (!session) return c.json({ error: "Unauthorized" }, 401);
    await auth.api.updateUser({ headers: c.req.raw.headers, body: { image: null } });
    await forget(c, session.user.image, session.user.id);
    return c.json({ image: null });
  });

  /** Settings > General: the active workspace's logo. Owners and admins. */
  app.post("/api/account/logo", async (c) => {
    const session = await signedIn(c);
    if (!session) return c.json({ error: "Unauthorized" }, 401);
    const account = await identityOfSession(session);
    if (!can(account.role, "member.manage")) return c.json({ error: "Forbidden" }, 403);
    const image = await readImage(c);
    if (image instanceof Response) return image;
    const org = await ensureOrg(account.accountId);
    const url = await store(c, account.accountId, "logo", image);
    await db.update(organization).set({ logo: url }).where(eq(organization.id, org.id));
    await forget(c, org.logo, account.accountId);
    return c.json({ logo: url });
  });

  app.post("/api/account/logo/remove", async (c) => {
    const session = await signedIn(c);
    if (!session) return c.json({ error: "Unauthorized" }, 401);
    const account = await identityOfSession(session);
    if (!can(account.role, "member.manage")) return c.json({ error: "Forbidden" }, 403);
    const org = await orgOf(account.accountId);
    if (org?.logo) {
      await db.update(organization).set({ logo: null }).where(eq(organization.id, org.id));
      await forget(c, org.logo, account.accountId);
    }
    return c.json({ logo: null });
  });

  /**
   * Settings > General > Delete workspace. A workspace is its owner's account
   * (lib/account.ts), so this is the account deletion the admin panel does
   * (routes/admin.ts), asked for by the owner: every system first, then the
   * user row, which takes sessions, the team and its memberships with it.
   * The name is typed again here so a stray request can't do it.
   */
  app.post("/api/account/delete", async (c) => {
    const session = await signedIn(c);
    if (!session) return c.json({ error: "Unauthorized" }, 401);
    const account = await identityOfSession(session);
    if (account.memberId || account.accountId !== session.user.id || !can(account.role, "billing"))
      return c.json({ error: "Forbidden", message: "Only the owner can delete this workspace." }, 403);
    const body = (await c.req.json().catch(() => null)) as { confirm?: unknown } | null;
    const org = await orgOf(account.accountId);
    // Unnamed: "Ada's Workspace", as the dashboard shows it (defaultWorkspaceName).
    const first = session.user.name?.trim().split(/\s+/)[0];
    const name = org?.name ?? (first ? `${first}'s Workspace` : "Workspace");
    if (typeof body?.confirm !== "string" || body.confirm.trim() !== name.trim())
      return c.json({ error: "Bad request", message: `Type ${name} to confirm.` }, 400);

    await deleteAccountEverywhere(c.env, session.user.id, session.user.email);
    const { $context } = await loadAuth();
    const ctx = await $context;
    await ctx.internalAdapter.deleteUserSessions(session.user.id);
    await ctx.internalAdapter.deleteUser(session.user.id);
    return c.body(null, 204);
  });
}
