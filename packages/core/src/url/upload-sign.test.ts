import { test } from "node:test";
import assert from "node:assert/strict";
import { isSignableFolder, uploadSignExpires } from "./upload-sign";

// Self-hosted used to sign a fractional `expires` for expiresIn: 1.5 and to
// accept a ".." folder, while the Cloud refused both.
test("one /upload/sign rule for both products", () => {
  const now = 1_000_000_500;
  assert.equal(uploadSignExpires(1.5, now), 1_000_001);
  assert.equal(uploadSignExpires(undefined, now), 1_000_000 + 300);
  assert.equal(uploadSignExpires(99_999, now), 1_000_000 + 3600);
  assert.equal(uploadSignExpires(-5, now), 1_000_001);
  assert.ok(isSignableFolder("photos/2026"));
  assert.ok(isSignableFolder(""));
  assert.equal(isSignableFolder("photos/../other"), false);
  assert.equal(isSignableFolder("a\\..\\b"), false);
});
