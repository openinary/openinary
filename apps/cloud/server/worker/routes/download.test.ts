import assert from "node:assert/strict";

process.env.BETTER_AUTH_SECRET ??= "check-secret-long-enough-to-not-warn-xx";
process.env.BETTER_AUTH_URL ??= "http://localhost:3100";
process.env.CORS_ORIGIN ??= "https://app.openinary.dev";
process.env.DATABASE_URL ??= "postgresql://u:p@localhost/db";

const { downloadPath } = await import("./download.js");

assert.equal(downloadPath("photos/cat.jpg"), "photos/cat.jpg");
assert.equal(downloadPath("Vid%C3%A9os/clip.mp4"), "Vidéos/clip.mp4");
assert.equal(downloadPath("a%5Cb//c.jpg"), "a/b/c.jpg");
assert.equal(downloadPath("/lead/slash.png"), "lead/slash.png");
// A ".." inside a name is part of the name, not a traversal.
assert.equal(downloadPath("v1..final.png"), "v1..final.png");

for (const rejected of [
  "../secret.jpg",
  "a/%2E%2E/b.jpg",
  "a/./b.jpg",
  "x%00.jpg",
  "%E0%A4%A",
  "//",
]) {
  assert.equal(downloadPath(rejected), null, rejected);
}

console.log("download path: ok");
