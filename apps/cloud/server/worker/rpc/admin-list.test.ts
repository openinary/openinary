// The admin user list's filters, run as real SQL: an in-memory SQLite answers
// the D1 binding, so the correlated subqueries (last seen, key count) and the
// conditions are executed, not just pattern-matched.

import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { bindDb } from "../../shared/db/index.js";
import { fakeD1 } from "../../shared/db/fake-d1.js";
import { listAccounts, listInput } from "./admin.js";

const sqlite = new Database(":memory:");
sqlite.exec(`
  create table user (id text primary key, name text, email text, email_verified integer,
    created_at integer, banned integer, suspended integer);
  create table session (id text primary key, user_id text, updated_at integer, impersonated_by text);
  create table apikey (id text primary key, reference_id text);
`);
bindDb(fakeD1((query, params) => sqlite.prepare(query).raw().all(...(params as never[])) as unknown[][]));

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const users: [string, string, boolean, number, number | null, number][] = [
  // id, email, verified, joined days ago, banned, suspended
  ["fresh", "fresh@acme.io", true, 0.5, 0, 0],
  ["regular", "regular@acme.io", true, 40, 0, 0],
  ["unverified", "spam@junk.io", false, 2, null, 0],
  ["suspended", "bad@junk.io", true, 10, 0, 1],
  ["banned", "worse@junk.io", true, 20, 1, 0],
  ["agent", "x1@agents.openinary.invalid", false, 1, 0, 0],
];
const insertUser = sqlite.prepare("insert into user values (?, ?, ?, ?, ?, ?, ?)");
for (const [id, email, verified, days, banned, suspended] of users)
  insertUser.run(id, id, email, verified ? 1 : 0, now - days * DAY, banned, suspended);
const insertSession = sqlite.prepare("insert into session values (?, ?, ?, ?)");
insertSession.run("s1", "fresh", now - 3_600_000, null);
insertSession.run("s2", "regular", now - 20 * DAY, null);
// An admin looking at "spam" counts for nothing.
insertSession.run("s3", "unverified", now - 60_000, "admin");
sqlite.prepare("insert into apikey values (?, ?)").run("k1", "regular");
sqlite.prepare("insert into apikey values (?, ?)").run("k2", "regular");

const ids = async (filters: Record<string, unknown>) =>
  (await listAccounts(listInput.parse(filters))).users.map((u) => u.id);

assert.deepEqual(await ids({}), ["fresh", "agent", "unverified", "suspended", "banned", "regular"]);
assert.deepEqual(await ids({ status: "active" }), ["fresh", "unverified", "regular"]);
assert.deepEqual(await ids({ status: "suspended" }), ["suspended"]);
assert.deepEqual(await ids({ status: "banned" }), ["banned"]);
assert.deepEqual(await ids({ status: "agent" }), ["agent"]);
assert.deepEqual(await ids({ joined: "24h" }), ["fresh"]);
assert.deepEqual(await ids({ joined: "7d" }), ["fresh", "agent", "unverified"]);
assert.deepEqual(await ids({ seen: "24h" }), ["fresh"]);
assert.deepEqual(await ids({ seen: "30d" }), ["fresh", "regular"]);
assert.deepEqual(await ids({ seen: "inactive" }), ["agent", "unverified", "suspended", "banned"]);
assert.deepEqual(await ids({ apiKey: "yes" }), ["regular"]);
assert.deepEqual(await ids({ verified: "no" }), ["agent", "unverified"]);
assert.deepEqual(await ids({ search: "JUNK" }), ["unverified", "suspended", "banned"]);
assert.deepEqual(await ids({ status: "active", verified: "yes", seen: "30d" }), ["fresh", "regular"]);
assert.deepEqual((await ids({ sort: "seen" })).slice(0, 2), ["fresh", "regular"]);

const page = await listAccounts(listInput.parse({ limit: 2, offset: 0 }));
assert.equal(page.total, 6);
assert.equal(page.users.length, 2);
const regular = (await listAccounts(listInput.parse({ apiKey: "yes" }))).users[0];
assert.equal(regular.apiKeys, 2);
assert.equal(regular.lastSeen, new Date(now - 20 * DAY).toISOString());
assert.equal((await listAccounts(listInput.parse({ search: "spam" }))).users[0].lastSeen, null);

console.log("admin list filters ok");
