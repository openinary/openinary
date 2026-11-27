// External bucket credentials: sealed values open only for their own bucket
// and key, and endpoints can never point the Worker or container inward.

import assert from "node:assert/strict";
import { openSecret, sealSecret } from "./bucket-secrets.js";
import { checkEndpoint, isPublicAddress } from "./external-endpoint.js";

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
const OTHER_KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(9)));

const sealed = await sealSecret("s3cr3t/key+value", "bucket-a", KEY);
assert.match(sealed, /^v1\./);
assert.ok(!sealed.includes("s3cr3t"));
assert.equal(await openSecret(sealed, "bucket-a", KEY), "s3cr3t/key+value");
await assert.rejects(openSecret(sealed, "bucket-b", KEY));
await assert.rejects(openSecret(sealed, "bucket-a", OTHER_KEY));
await assert.rejects(sealSecret("x", "bucket-a", undefined));
const [v, iv, data] = sealed.split(".");
await assert.rejects(openSecret([v, iv, data.slice(0, -4)].join("."), "bucket-a", KEY));

assert.deepEqual(checkEndpoint("https://s3.eu-central-1.wasabisys.com/"), {
  endpoint: "https://s3.eu-central-1.wasabisys.com",
});
for (const bad of [
  "http://s3.example.com",
  "https://127.0.0.1",
  "https://[::1]",
  "https://localhost",
  "https://minio",
  "https://metadata.google.internal",
  "https://user:pass@s3.example.com",
  "https://s3.example.com/bucket",
  "file:///etc/passwd",
]) {
  assert.ok("error" in checkEndpoint(bad), bad);
}

for (const address of ["10.0.0.1", "172.20.1.1", "192.168.1.1", "127.0.0.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "::ffff:10.0.0.1"]) {
  assert.equal(isPublicAddress(address), false, address);
}
for (const address of ["8.8.8.8", "104.18.1.1", "2606:4700::1111"]) {
  assert.equal(isPublicAddress(address), true, address);
}

console.log("bucket-secrets ok");
