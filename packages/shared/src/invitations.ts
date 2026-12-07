/**
 * Invitations to a self-hosted instance. There is no mailer: an admin gets a
 * link (<web>/invite/<token>) to hand over. Only the token's SHA-256 is kept,
 * so the link is shown once; "regenerate" makes a new one and kills the old.
 * The API's routes are in apps/api routes/invitations.ts; an SSO sign-in by
 * an invited address takes the invitation's role in auth.ts.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";

import type { Database } from "./db";
import type { InvitationTable } from "./db/schema";
import type { Role } from "./permissions";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type Invitation = InvitationTable;
export type InviteState = "pending" | "expired" | "revoked" | "accepted";

export const hashInviteToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function inviteState(row: Invitation, now = Date.now()): InviteState {
  if (row.accepted_at != null) return "accepted";
  if (row.revoked_at != null) return "revoked";
  return row.expires_at <= now ? "expired" : "pending";
}

const newToken = () => randomBytes(32).toString("base64url");

/** A new invitation; an earlier open one for the same address is revoked. Returns the token, once. */
export async function createInvitation(
  db: Database,
  input: { email: string; role: Role; invitedBy: string | null },
  now = Date.now(),
): Promise<{ invitation: Invitation; token: string }> {
  const email = input.email.trim().toLowerCase();
  const token = newToken();
  const invitation: Invitation = {
    id: randomUUID(),
    token_hash: hashInviteToken(token),
    email,
    role: input.role,
    invited_by: input.invitedBy,
    created_at: now,
    expires_at: now + INVITE_TTL_MS,
    accepted_at: null,
    revoked_at: null,
  };
  await db.transaction().execute(async (trx) => {
    await trx
      .updateTable("invitation")
      .set({ revoked_at: now })
      .where("email", "=", email)
      .where("accepted_at", "is", null)
      .where("revoked_at", "is", null)
      .execute();
    await trx.insertInto("invitation").values(invitation).execute();
  });
  return { invitation, token };
}

/** Not accepted and not revoked, expired ones included (the list shows them as such), newest first. */
export function listOpenInvitations(db: Database): Promise<Invitation[]> {
  return db
    .selectFrom("invitation")
    .selectAll()
    .where("accepted_at", "is", null)
    .where("revoked_at", "is", null)
    .orderBy("created_at", "desc")
    .execute();
}

export async function revokeInvitation(db: Database, id: string, now = Date.now()): Promise<boolean> {
  const r = await db
    .updateTable("invitation")
    .set({ revoked_at: now })
    .where("id", "=", id)
    .where("accepted_at", "is", null)
    .where("revoked_at", "is", null)
    .executeTakeFirst();
  return Number(r.numUpdatedRows) > 0;
}

/** A new link and seven more days; the old link stops working. Null when it is no longer open. */
export async function regenerateInvitation(db: Database, id: string, now = Date.now()): Promise<string | null> {
  const token = newToken();
  const r = await db
    .updateTable("invitation")
    .set({ token_hash: hashInviteToken(token), expires_at: now + INVITE_TTL_MS })
    .where("id", "=", id)
    .where("accepted_at", "is", null)
    .where("revoked_at", "is", null)
    .executeTakeFirst();
  return Number(r.numUpdatedRows) > 0 ? token : null;
}

export function invitationByToken(db: Database, token: string): Promise<Invitation | undefined> {
  return db.selectFrom("invitation").selectAll().where("token_hash", "=", hashInviteToken(token)).executeTakeFirst();
}

/**
 * Marks a pending invitation accepted, atomically: of two tabs accepting the
 * same link, one gets it. Undefined when it isn't pending.
 */
export async function claimInvitation(db: Database, token: string, now = Date.now()): Promise<Invitation | undefined> {
  return db
    .updateTable("invitation")
    .set({ accepted_at: now })
    .where("token_hash", "=", hashInviteToken(token))
    .where("accepted_at", "is", null)
    .where("revoked_at", "is", null)
    .where("expires_at", ">", now)
    .returningAll()
    .executeTakeFirst();
}

/** Undoes claimInvitation when the account couldn't be made. */
export async function releaseInvitation(db: Database, id: string): Promise<void> {
  await db.updateTable("invitation").set({ accepted_at: null }).where("id", "=", id).execute();
}

/** The pending invitation for an address, for an SSO sign-in to take its role. */
export function pendingInvitationFor(db: Database, email: string, now = Date.now()): Promise<Invitation | undefined> {
  return db
    .selectFrom("invitation")
    .selectAll()
    .where("email", "=", email.trim().toLowerCase())
    .where("accepted_at", "is", null)
    .where("revoked_at", "is", null)
    .where("expires_at", ">", now)
    .orderBy("created_at", "desc")
    .executeTakeFirst();
}

export async function acceptInvitationsFor(db: Database, email: string, now = Date.now()): Promise<void> {
  await db
    .updateTable("invitation")
    .set({ accepted_at: now })
    .where("email", "=", email.trim().toLowerCase())
    .where("accepted_at", "is", null)
    .where("revoked_at", "is", null)
    .where("expires_at", ">", now)
    .execute();
}
