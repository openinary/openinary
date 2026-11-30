// Serving never asks Postgres which kind a bucket is: the BUCKET_OWNERS KV
// says, and each isolate remembers. A managed bucket costs one KV read per
// isolate, ever; an external one is opened with BETTER_AUTH_SECRET.

import assert from "node:assert/strict";

process.env.BETTER_AUTH_SECRET = "z".repeat(32);
const {
  externalConnection,
  publishConnection,
  sealConnection,
  sealedConnection,
  unpublishConnection,
} = await import("./external-bucket.js");

const store = new Map<string, string>();
let reads = 0;
const kv = {
  get: async (key: string) => {
    reads++;
    return store.get(key) ?? null;
  },
  put: async (key: string, value: string) => void store.set(key, value),
  delete: async (key: string) => void store.delete(key),
};

// Managed: one read, then remembered for good.
assert.equal(await sealedConnection(kv, "managed-1"), null);
assert.equal(await sealedConnection(kv, "managed-1"), null);
assert.equal(await externalConnection(kv, "managed-1"), null);
assert.equal(reads, 1);

// External: published at connect, opened with the auth secret.
const { columns, sealed } = await sealConnection("ext-1", {
  name: "Mine",
  provider: "wasabi",
  endpoint: "https://s3.eu-central-1.wasabisys.com",
  region: "eu-central-1",
  bucketName: "media",
  prefix: "site",
  accessKeyId: "AKIA1234",
  secretAccessKey: "very-secret",
});
assert.equal(columns.secretEnc, sealed.secretEnc);
assert.ok(!JSON.stringify(sealed).includes("very-secret"));
assert.equal(sealed.prefix, "site/");
await publishConnection(kv, sealed);
assert.ok(!store.get("storage:ext-1")?.includes("very-secret"), "KV holds the sealed key only");
const opened = await externalConnection(kv, "ext-1");
assert.equal(opened?.secretAccessKey, "very-secret");
assert.equal(opened?.bucketName, "media");

// Disconnected: served as nothing external any more.
await unpublishConnection(kv, "ext-1");
assert.equal(await sealedConnection(kv, "ext-1"), null);

console.log("external-bucket ok");
