// The server enforces every permission through can(), and the Cloud
// dashboard hides what it refuses with the same function, so a wrong row here
// is a member reaching billing.

import assert from "node:assert/strict";
import { can } from "./permissions.js";

const matrix = {
  owner: { media: true, "bucket.manage": true, "apiKey.manage": true, "member.manage": true, billing: true },
  admin: { media: true, "bucket.manage": true, "apiKey.manage": true, "member.manage": true, billing: false },
  member: { media: true, "bucket.manage": false, "apiKey.manage": false, "member.manage": false, billing: false },
} as const;
for (const [role, actions] of Object.entries(matrix)) {
  for (const [action, expected] of Object.entries(actions)) {
    assert.equal(can(role as "owner", action as "media"), expected, `${role} ${action}`);
  }
}
assert.equal(can("intruder" as "owner", "media"), false, "unknown role");

console.log("permissions: ok");
