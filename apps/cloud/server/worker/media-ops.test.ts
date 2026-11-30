import assert from "node:assert/strict";

process.env.BETTER_AUTH_SECRET ??= "check-secret-long-enough-to-not-warn-xx";
process.env.BETTER_AUTH_URL ??= "http://localhost:3100";
process.env.CORS_ORIGIN ??= "https://app.openinary.dev";
process.env.DATABASE_URL ??= "postgresql://u:p@localhost/db";

const { isRefusal, normalizeFolder, storageKey } = await import("./media-ops.js");

// Folders are written by the same rule paths are read by: one the read side
// refuses is never created.
assert.equal(normalizeFolder(" /Photos//2024/ "), "Photos/2024");
assert.equal(normalizeFolder(undefined), "");
for (const raw of ["..", "a/..", "./a", "a\\..\\b"]) assert.equal(normalizeFolder(raw), null, raw);

// Paths as clients and agents write them still name the same key.
assert.equal(storageKey("/products/shoe.jpg/"), "products/shoe.jpg");
assert.equal(storageKey("Vidéos/clip.mp4"), "Vidéos/clip.mp4");
assert.equal(storageKey("v1..final.png"), "v1..final.png");

// A decoded "%2e%2e" segment used to pass through as a literal key, where
// self-hosted answers 400.
for (const raw of ["a/../b.jpg", "../b.jpg", "a/./b.jpg"]) {
  const key = storageKey(raw);
  assert.ok(isRefusal(key) && key.refused.status === 400, raw);
}
const empty = storageKey("//");
assert.ok(isRefusal(empty) && empty.refused.message === "File path is required");

console.log("media-ops storage key: ok");
