import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { bucketsSuite } from "./buckets.suite";

bucketsSuite("sqlite");

test("a sealed secret only opens for its own bucket", async () => {
  process.env.BETTER_AUTH_SECRET ??= "x".repeat(32);
  // Generated per run: a throwaway value, never a real credential.
  const secret = `test-secret-${randomUUID()}`;
  const { encryptSecret, decryptSecret } = await import("../config/bucket-secrets");
  const sealed = encryptSecret(secret, "bucket-a");
  assert.equal(decryptSecret(sealed, "bucket-a"), secret);
  assert.throws(() => decryptSecret(sealed, "bucket-b"));
  const [v, iv, tag, data] = sealed.split(".");
  const flipped = Buffer.from(data, "base64url");
  flipped[0] ^= 1;
  assert.throws(() => decryptSecret([v, iv, tag, flipped.toString("base64url")].join("."), "bucket-a"));
  assert.throws(() => decryptSecret([v, iv, tag.slice(0, 8), data].join("."), "bucket-a"));
});
