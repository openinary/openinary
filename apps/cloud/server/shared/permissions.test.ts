// The server enforces every permission through can(), and the Cloud
// dashboard hides what it refuses with the same function, so a wrong row here
// is a member reaching billing, or a viewer deleting files.

import assert from "node:assert/strict";
import { can, isWriteMethod } from "./permissions.js";

const matrix = {
  owner: { "media.write": true, "bucket.manage": true, "apiKey.manage": true, "member.manage": true, billing: true },
  admin: { "media.write": true, "bucket.manage": true, "apiKey.manage": true, "member.manage": true, billing: false },
  member: { "media.write": true, "bucket.manage": false, "apiKey.manage": false, "member.manage": false, billing: false },
  viewer: { "media.write": false, "bucket.manage": false, "apiKey.manage": false, "member.manage": false, billing: false },
} as const;
for (const [role, actions] of Object.entries(matrix)) {
  for (const [action, expected] of Object.entries(actions)) {
    assert.equal(can(role as "owner", action as "billing"), expected, `${role} ${action}`);
  }
}
assert.equal(can("intruder" as "owner", "billing"), false, "unknown role");
assert.equal(can("intruder" as "owner", "media.write"), false, "unknown role writes nothing");

// Settings > AI & MCP switches and disconnecting others' agents.
for (const [role, expected] of [["owner", true], ["admin", true], ["member", false], ["viewer", false]] as const) {
  assert.equal(can(role, "agent.manage"), expected, `${role} agent.manage`);
}

assert.equal(isWriteMethod("GET"), false);
assert.equal(isWriteMethod("head"), false);
assert.equal(isWriteMethod("OPTIONS"), false);
for (const m of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal(isWriteMethod(m), true, m);

console.log("permissions: ok");
