// External bucket credentials: sealed values open only for their own bucket
// and key, and endpoint addresses can never point the container inward.

import assert from "node:assert/strict";
import { openSecret, sealSecret } from "./bucket-secrets.js";
import { isPublicAddress } from "./external-endpoint.js";

const KEY = "x".repeat(32);
const OTHER_KEY = "y".repeat(32);

const sealed = await sealSecret("fake-secret", "bucket-a", KEY);
assert.match(sealed, /^v1\./);
assert.ok(!sealed.includes("fake-secret"));
assert.equal(await openSecret(sealed, "bucket-a", KEY), "fake-secret");
await assert.rejects(openSecret(sealed, "bucket-b", KEY));
await assert.rejects(openSecret(sealed, "bucket-a", OTHER_KEY));
await assert.rejects(sealSecret("x", "bucket-a", undefined));
const [v, iv, data] = sealed.split(".");
await assert.rejects(openSecret([v, iv, data.slice(0, -4)].join("."), "bucket-a", KEY));

for (const address of ["10.0.0.1", "172.20.1.1", "192.168.1.1", "127.0.0.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "::ffff:10.0.0.1"]) {
  assert.equal(isPublicAddress(address), false, address);
}
for (const address of ["8.8.8.8", "104.18.1.1", "2606:4700::1111"]) {
  assert.equal(isPublicAddress(address), true, address);
}

console.log("bucket-secrets ok");
