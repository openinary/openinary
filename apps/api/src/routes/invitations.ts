import { Hono } from "hono";
import {
  claimInvitation,
  createInvitation,
  getDatabase,
  type Invitation,
  invitationByToken,
  inviteState,
  isRole,
  kvGet,
  listOpenInvitations,
  regenerateInvitation,
  releaseInvitation,
  revokeInvitation,
} from "shared";
import { getAuth, getAuthPolicy } from "shared/auth";
import { logger, serializeError } from "@openinary/core";
import type { AuthVariables } from "../middleware/auth";
import { apiKeyAuth, requirePermission } from "../middleware/auth";
import { publicRateLimit } from "../middleware/rate-limit";

/**
 * Invitations (shared/invitations.ts). Admins (users:manage) create, list,
 * revoke and regenerate them; the token in the link is the only credential
 * the public preview and accept routes take. The dashboard builds the link
 * (<its origin>/invite/<token>) from the token, which is returned only here.
 */
const invitations = new Hono<AuthVariables>();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const view = (row: Invitation) => ({
  id: row.id,
  email: row.email,
  role: row.role,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  state: inviteState(row),
});
const body = async (c: { req: { json: () => Promise<unknown> } }) =>
  ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;

// Public: what the invite page shows, and accepting it.
invitations.get("/token/:token", publicRateLimit, async (c) => {
  const row = await invitationByToken(await getDatabase(), c.req.param("token") ?? "");
  if (!row) return c.json({ error: "Not found", message: "This invite link doesn't work." }, 404);
  const workspace = await kvGet(await getDatabase(), "workspace").catch(() => undefined);
  const name = workspace ? ((JSON.parse(workspace) as { name?: string }).name ?? null) : null;
  return c.json({ email: row.email, role: row.role, state: inviteState(row), workspace: name });
});

invitations.post("/token/:token/accept", publicRateLimit, async (c) => {
  if (!getAuthPolicy().passwordLogin)
    return c.json({ error: "Forbidden", message: "Sign in with single sign-on to accept." }, 403);
  const { name, password } = await body(c);
  if (typeof name !== "string" || !name.trim() || name.length > 80)
    return c.json({ error: "Bad request", message: "Enter your name." }, 400);
  if (typeof password !== "string" || password.length < 8 || password.length > 128)
    return c.json({ error: "Bad request", message: "Use at least 8 characters." }, 400);
  const db = await getDatabase();
  const row = await claimInvitation(db, c.req.param("token") ?? "");
  if (!row) return c.json({ error: "Gone", message: "This invite has expired or was revoked. Ask for a new one." }, 410);
  try {
    // Server-side (no request): the admin plugin takes it as the instance's
    // own call, and auth.ts gives it the chosen role and vouches for the email.
    await (await getAuth()).api.createUser({
      body: { email: row.email, name: name.trim(), password, role: isRole(row.role) ? row.role : "viewer" },
    });
  } catch (error) {
    await releaseInvitation(db, row.id);
    const message = error instanceof Error ? error.message : "";
    if (/exist/i.test(message))
      return c.json({ error: "Conflict", message: "This email already has an account here. Sign in instead." }, 409);
    logger.error({ error: serializeError(error) }, "Accepting an invitation failed");
    return c.json({ error: "Error", message: "Couldn't create your account. Try again." }, 500);
  }
  return c.json({ email: row.email });
});

// Admins.
const admin = requirePermission("users:manage");

invitations.get("/", apiKeyAuth, admin, async (c) => c.json({ invitations: (await listOpenInvitations(await getDatabase())).map(view) }));

invitations.post("/", apiKeyAuth, admin, async (c) => {
  const { email, role } = await body(c);
  if (typeof email !== "string" || !EMAIL.test(email.trim()))
    return c.json({ error: "Bad request", message: "That doesn't look like an email address." }, 400);
  if (!isRole(role)) return c.json({ error: "Bad request", message: "Role must be admin, member or viewer." }, 400);
  const db = await getDatabase();
  const taken = await db
    .selectFrom("user")
    .select("id")
    .where("email", "=", email.trim().toLowerCase())
    .executeTakeFirst();
  if (taken) return c.json({ error: "Conflict", message: `${email.trim()} already has an account here.` }, 409);
  const { invitation, token } = await createInvitation(db, { email, role, invitedBy: c.get("user")?.id ?? null });
  return c.json({ invitation: view(invitation), token }, 201);
});

invitations.delete("/:id", apiKeyAuth, admin, async (c) => {
  const ok = await revokeInvitation(await getDatabase(), c.req.param("id") ?? "");
  return ok ? c.body(null, 204) : c.json({ error: "Not found" }, 404);
});

invitations.post("/:id/regenerate", apiKeyAuth, admin, async (c) => {
  const token = await regenerateInvitation(await getDatabase(), c.req.param("id") ?? "");
  return token ? c.json({ token }) : c.json({ error: "Not found" }, 404);
});

export default invitations;
