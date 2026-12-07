import assert from "node:assert/strict";
import { test } from "node:test";

import {
  claimInvitation,
  createInvitation,
  INVITE_TTL_MS,
  invitationByToken,
  inviteState,
  listOpenInvitations,
  regenerateInvitation,
  revokeInvitation,
} from "./invitations";
import { openSqliteTestDatabase } from "./testing";

test("an invite link works once, until it expires, is revoked or regenerated", async () => {
  const db = await openSqliteTestDatabase();
  const now = 1_000_000;

  const a = await createInvitation(db, { email: " Ines@Acme.com ", role: "member", invitedBy: null }, now);
  assert.equal(a.invitation.email, "ines@acme.com");
  // Only the hash is stored.
  const stored = await invitationByToken(db, a.token);
  assert.ok(stored && stored.token_hash !== a.token);

  // Expired: can't be claimed, shows as expired.
  assert.equal(await claimInvitation(db, a.token, now + INVITE_TTL_MS), undefined);
  assert.equal(inviteState(stored!, now + INVITE_TTL_MS), "expired");

  // Regenerated: the old link is dead, the new one works, once.
  const fresh = await regenerateInvitation(db, a.invitation.id, now + INVITE_TTL_MS);
  assert.ok(fresh);
  assert.equal(await claimInvitation(db, a.token, now + INVITE_TTL_MS + 1), undefined);
  assert.equal((await claimInvitation(db, fresh!, now + INVITE_TTL_MS + 1))?.role, "member");
  assert.equal(await claimInvitation(db, fresh!, now + INVITE_TTL_MS + 2), undefined);

  // Revoked: dead, and gone from the open list. A new invite revokes the old one.
  const b = await createInvitation(db, { email: "max@acme.com", role: "viewer", invitedBy: null }, now);
  const c = await createInvitation(db, { email: "max@acme.com", role: "admin", invitedBy: null }, now);
  assert.equal(await claimInvitation(db, b.token, now + 1), undefined);
  assert.deepEqual((await listOpenInvitations(db)).map((i) => i.id), [c.invitation.id]);
  assert.equal(await revokeInvitation(db, c.invitation.id, now + 1), true);
  assert.equal(await claimInvitation(db, c.token, now + 2), undefined);
  assert.equal(await regenerateInvitation(db, c.invitation.id, now + 2), null);
  assert.deepEqual(await listOpenInvitations(db), []);
});
