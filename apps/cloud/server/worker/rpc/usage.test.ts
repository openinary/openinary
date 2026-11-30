// The Get started checklist for a team member. POST /upload marks "your app
// uploaded" on the account's UsageMeter, so a member must read it from there,
// not from the meter named after their own user id.

import assert from "node:assert/strict";
import { call } from "@orpc/server";

process.env.DATABASE_URL = "postgresql://u:p@db.test/db";
process.env.TEAMS_ENABLED = "true";

// The one query: the member's membership in owner-a's team.
globalThis.fetch = (async () =>
  Response.json({
    command: "SELECT",
    rowCount: 1,
    fields: ["id", "role", "owner_user_id", "active_bucket_id"].map((name) => ({ name, dataTypeID: 25 })),
    rows: [["m1", "member", "owner-a", null]],
  })) as unknown as typeof fetch;

const { usageRouter } = await import("./usage.js");

const meters: string[] = [];
const env = {
  USAGE_METER: {
    idFromName: (name: string) => name,
    get: (id: string) => ({
      apiUploadSeen: async () => {
        meters.push(id);
        return id === "owner-a";
      },
      onboarded: async () => true,
    }),
  },
};

const result = await call(usageRouter.onboarding, undefined, {
  context: {
    session: {
      user: { id: "member-1", name: "M", email: "m@example.com", createdAt: new Date() },
      session: { activeOrganizationId: "org-1" },
    },
    headers: new Headers(),
    env,
  } as never,
});

assert.deepEqual(meters, ["owner-a"], "the uploaded flag must come from the account's meter");
assert.deepEqual(result, { uploaded: true, onboarded: true });

console.log("usage onboarding: ok");
