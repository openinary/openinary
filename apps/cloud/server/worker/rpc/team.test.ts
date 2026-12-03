// The team router: nothing reaches it without a session, and nothing but the
// overview and the account switch reaches it outside the teams rollout. Both
// are decided before any query, so this needs no database.

import assert from "node:assert/strict";
import { call, ORPCError } from "@orpc/server";

process.env.DATABASE_URL ??= "postgresql://u:p@localhost/db";
process.env.TEAMS_ENABLED = "false";

const { teamRouter } = await import("./team.js");

const context = (session: unknown) =>
  ({ session, headers: new Headers(), env: {} }) as never;
const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "resolved",
    (error) => (error instanceof ORPCError ? error.code : String(error)),
  );

// The one public route: what an invitation link's holder may see before signing in.
const PUBLIC = new Set(["invitationPreview"]);
for (const [name, procedure] of Object.entries(teamRouter)) {
  if (PUBLIC.has(name)) continue;
  assert.equal(
    await codeOf(call(procedure as never, {}, { context: context(null) })),
    "UNAUTHORIZED",
    `team.${name} without a session`,
  );
}

// A signed-in owner of their own account (no team selected, so no query).
const owner = {
  user: { id: "owner-x", name: "O", email: "o@example.com" },
  session: { activeOrganizationId: null },
};
assert.equal(
  await codeOf(call(teamRouter.members, undefined, { context: context(owner) })),
  "FORBIDDEN",
  "team.members outside the rollout",
);
assert.equal(
  await codeOf(
    call(teamRouter.invite, { email: "a@example.com", role: "member" }, { context: context(owner) }),
  ),
  "FORBIDDEN",
  "team.invite outside the rollout",
);

console.log("team router: ok");
