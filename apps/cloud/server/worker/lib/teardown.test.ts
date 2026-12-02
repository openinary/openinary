// The two destructive paths, step by step: DELETE /buckets/:id and the admin
// panel's account deletion. They used to be written twice and had drifted
// (account deletion never unpublished an external bucket's sealed secret), so
// this pins every system each one touches, in order. Postgres, Autumn, Attio
// and Loops are all plain fetches, so one fetch stub records them.

import assert from "node:assert/strict";

process.env.DATABASE_URL = "postgresql://u:p@db.test/db";
process.env.AUTUMN_SECRET_KEY = "am_sk_test_teardown";
process.env.ATTIO_API_KEY = "attio-test";
process.env.LOOPS_API_KEY = "loops-test";

const steps: string[] = [];

// --- Postgres (neon-http), with just enough state for the bucket table ---
type Row = Record<string, string | number | boolean | null>;
const bucket = (id: string, active: boolean): Row => ({
  id,
  user_id: "acct",
  name: id,
  active,
  created_at: "2026-01-01 00:00:00",
  storage_bytes: 0,
  storage_file_count: 0,
  storage: "managed",
  provider: null,
  endpoint: null,
  region: null,
  bucket_name: null,
  prefix: null,
  access_key_id: null,
});
let buckets: Row[] = [];
const apikeys: Row[] = [
  { id: "key-pinned", reference_id: "acct", metadata: '{"bucketId":"b1"}', enabled: true, created_at: "2026-01-01 00:00:00", request_count: 0 },
  { id: "key-other", reference_id: "acct", metadata: '{"bucketId":"b2"}', enabled: true, created_at: "2026-01-01 00:00:00", request_count: 0 },
];

function sqlResult(query: string, params: unknown[]) {
  const verb = query.split(" ")[0];
  const table = query.match(/(?:from|into|update) "(\w+)"/)?.[1];
  steps.push(`sql ${verb} ${table}`);
  let rows: Row[] = [];
  if (table === "bucket" && verb === "delete") {
    const byId = query.includes('"bucket"."id" =');
    buckets = buckets.filter((b) => (byId ? b.id : b.user_id) !== params[0]);
  }
  if (table === "bucket" && verb === "select") rows = buckets;
  if (table === "apikey" && verb === "select") rows = apikeys;
  const columns =
    verb === "select"
      ? query
          .slice(7, query.indexOf(" from "))
          .split(", ")
          .map((c) => c.match(/"(\w+)"$/)?.[1] ?? c)
      : [];
  return {
    command: verb.toUpperCase(),
    rowCount: rows.length,
    fields: columns.map((name) => ({
      name,
      dataTypeID: typeof rows[0]?.[name] === "boolean" ? 16 : typeof rows[0]?.[name] === "number" ? 23 : 25,
    })),
    rows: rows.map((r) =>
      columns.map((c) => (r[c] == null ? null : typeof r[c] === "boolean" ? (r[c] ? "t" : "f") : String(r[c]))),
    ),
  };
}

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.pathname === "/sql") {
    const { query, params } = JSON.parse(String(init?.body));
    return Response.json(sqlResult(query, params));
  }
  const method = input instanceof Request ? input.method : (init?.method ?? "GET");
  steps.push(`${url.hostname} ${method} ${url.pathname}`);
  return Response.json(url.hostname.includes("attio") ? { data: [] } : { success: true });
}) as typeof fetch;

// --- R2, KV and the UsageMeter ---
const objects = ["public/ugc/acct/b1/a.jpg", "public/ugc/acct/b2/b.jpg"];
const env = {
  MEDIA_BUCKET: {
    list: async ({ prefix }: { prefix: string }) => ({
      objects: objects.filter((k) => k.startsWith(prefix)).map((key) => ({ key, size: 5 })),
      truncated: false,
    }),
    delete: async (keys: string | string[]) => void steps.push(`r2 delete ${[keys].flat().join(",")}`),
  },
  BUCKET_OWNERS: {
    get: async () => null,
    put: async () => {},
    delete: async (key: string) => void steps.push(`kv delete ${key}`),
  },
  USAGE_METER: {
    idFromName: (name: string) => name,
    get: (id: string) => ({
      forgetBucket: async (bucketId: string) => void steps.push(`meter ${id} forgetBucket ${bucketId}`),
      wipe: async () => void steps.push(`meter ${id} wipe`),
    }),
  },
} as unknown as Parameters<typeof deleteBucketEverywhere>[0];

const { deleteAccountEverywhere, deleteBucketEverywhere } = await import("./teardown.js");

// One bucket.
buckets = [bucket("b1", true), bucket("b2", false)];
steps.length = 0;
assert.equal(await deleteBucketEverywhere(env, "acct", "b1"), 5);
assert.deepEqual(steps, [
  "r2 delete public/ugc/acct/b1/a.jpg",
  "sql delete media_duration",
  "sql delete video_job",
  "kv delete storage:b1",
  "sql select apikey",
  "sql delete apikey",
  "sql delete bucket",
  "sql select bucket",
  // b1 held `active`, so it moves to the survivor.
  "sql select bucket",
  "sql update bucket",
  "sql update bucket",
  "meter acct forgetBucket b1",
  "kv delete b1",
]);

// The whole account.
buckets = [bucket("b1", true), bucket("b2", false)];
steps.length = 0;
await deleteAccountEverywhere(env, "acct", "someone@example.com");
assert.deepEqual(steps, [
  "sql select bucket",
  "r2 delete public/ugc/acct/b1/a.jpg",
  "sql delete media_duration",
  "sql delete video_job",
  "kv delete storage:b1",
  "r2 delete public/ugc/acct/b2/b.jpg",
  "sql delete media_duration",
  "sql delete video_job",
  "kv delete storage:b2",
  "sql delete media_duration",
  "sql delete video_job",
  "meter acct wipe",
  "kv delete b1",
  "kv delete b2",
  "sql delete bucket",
  "sql delete bucket_environment",
  "api.useautumn.com POST /v1/customers.delete",
  "api.attio.com POST /v2/objects/people/records/query",
  "app.loops.so POST /api/v1/contacts/delete",
]);
assert.equal(buckets.length, 0);

console.log("teardown: ok");
