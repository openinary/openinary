import assert from "node:assert/strict";
import { test } from "node:test";
import { fileKind } from "../src/file-kind";

test("reads the kind off the extension", () => {
  assert.equal(fileKind("hero-banner.JPG"), "image");
  assert.equal(fileKind("launch.v2.mp4"), "video");
  assert.equal(fileKind("openinary.config.ts"), "code");
  assert.equal(fileKind("LICENSE"), "file");
  assert.equal(fileKind("mp4"), "file");
});
