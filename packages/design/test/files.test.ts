import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBytes, isAccepted, sortFiles } from "../src/files";

const file = (name: string, type: string, size = 10) => ({ name, type, size }) as File;

test("follows the accept attribute", () => {
  assert.ok(isAccepted(file("a.PNG", "image/png"), "image/*"));
  assert.ok(isAccepted(file("a.HEIC", ""), "image/*, .heic"));
  assert.ok(isAccepted(file("a.mp4", "video/mp4"), "video/mp4"));
  assert.ok(isAccepted(file("a.txt", "text/plain")));
  assert.ok(!isAccepted(file("a.pdf", "application/pdf"), "image/*,.mp4"));
});

test("says why a file is refused", () => {
  const { taken, refused } = sortFiles(
    [file("notes.pdf", "application/pdf"), file("big.png", "image/png", 3 * 1024 ** 2), file("a.png", "image/png"), file("b.png", "image/png")],
    { accept: "image/*", maxSize: 2 * 1024 ** 2 },
  );
  assert.deepEqual(taken.map((f) => f.name), ["a.png"]);
  assert.deepEqual(refused.map((r) => r.reason), ["type", "size", "count"]);
  assert.equal(refused[1].message, "big.png is 3 MB. The limit is 2 MB.");
});

test("writes a size", () => {
  assert.deepEqual([0, 512, 421_888, 40_055_603, 1024 ** 2 - 1].map(formatBytes), ["0 B", "512 B", "412 KB", "38.2 MB", "1 MB"]);
});
