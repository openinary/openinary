// The Neon -> D1 copy is the one place a migration bug loses data silently:
// a timestamp read in local time, a boolean as text, an array double-encoded.

import assert from "node:assert/strict";
import { TABLE_ORDER, schemaTables, sqlValue, upsertFor } from "./neon-to-d1.js";

const tables = schemaTables();
assert.deepEqual([...tables.keys()].sort(), [...TABLE_ORDER].sort(), "every table copied, once");

const col = (table: string, name: string) => {
  const c = tables.get(table)?.find((x) => x.name === name);
  assert.ok(c, `${table}.${name}`);
  return c;
};

// timestamp without time zone, as row_to_json writes it: UTC, whatever TZ says.
assert.equal(sqlValue(col("user", "created_at"), "2026-12-14T09:30:00.123456"), String(Date.UTC(2026, 11, 14, 9, 30, 0, 123)));
assert.equal(sqlValue(col("user", "created_at"), "2026-12-14T09:30:00+00:00"), String(Date.UTC(2026, 11, 14, 9, 30)));
assert.equal(sqlValue(col("session", "expires_at"), null), "NULL");

assert.equal(sqlValue(col("user", "email_verified"), true), "1");
assert.equal(sqlValue(col("user", "banned"), false), "0");

// bigint columns (epoch ms) stay numbers.
assert.equal(sqlValue(col("video_job", "created_at"), 1765704600123), "1765704600123");
assert.equal(sqlValue(col("media_duration", "seconds"), 12.5), "12.5");

// text[] and jsonb become their JSON text, once.
assert.equal(sqlValue(col("oauth_client", "redirect_uris"), ["http://localhost:1/cb"]), `'["http://localhost:1/cb"]'`);
assert.equal(sqlValue(col("mcp_settings", "disabled_tools"), []), `'[]'`);
assert.equal(sqlValue(col("oauth_client", "metadata"), { a: "it's" }), `'{"a":"it''s"}'`);
assert.equal(sqlValue(col("user", "name"), "O'Brien"), `'O''Brien'`);

// An upsert, never a replace (a replace deletes first and cascades).
const dropped = new Set<string>();
const stmt = upsertFor("bucket", tables.get("bucket") ?? [], { id: "b1", user_id: "u1", name: "x", legacy: 1 }, dropped);
assert.match(stmt, /^INSERT INTO "bucket" \("id", "user_id", "name"\) VALUES \('b1', 'u1', 'x'\) ON CONFLICT \("id"\) DO UPDATE SET "user_id" = excluded\."user_id", "name" = excluded\."name";$/);
assert.deepEqual([...dropped], ["bucket.legacy"]);

console.log("neon-to-d1: ok");
