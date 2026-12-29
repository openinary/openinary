import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import sharp from "sharp";
import { splitTransformPath } from "../url/grammar";
import { TransformService } from "./transform.service";
import { enginePathsIn } from "../config/paths";
import { Compression } from "../utils/image/compression";

/** A service over a temp public folder holding photo.jpg, counting encodes. */
const withService = async (
  fn: (service: TransformService, encodes: () => number, publicDir: string) => Promise<void>,
) => {
  const dir = await mkdtemp(join(tmpdir(), "concurrent-renders-"));
  const original = Compression.prototype.optimizeForDelivery;
  let encodes = 0;
  Compression.prototype.optimizeForDelivery = function (...args) {
    encodes++;
    return original.apply(this, args);
  };
  try {
    await mkdir(join(dir, "public"));
    await sharp({ create: { width: 640, height: 480, channels: 3, background: "#c33" } })
      .jpeg()
      .toFile(join(dir, "public", "photo.jpg"));
    await fn(new TransformService(null, {} as any, enginePathsIn(dir)), () => encodes, join(dir, "public"));
  } finally {
    Compression.prototype.optimizeForDelivery = original;
    await rm(dir, { recursive: true, force: true });
  }
};

const request = (path: string, acceptHeader = "image/webp") => ({
  ...splitTransformPath(path),
  userAgent: "test-client",
  acceptHeader,
});

test("simultaneous requests for one derivative render it once", async () => {
  await withService(async (service, encodes) => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => service.transform(request("w_320/photo.jpg"))),
    );
    assert.equal(encodes(), 1);
    for (const result of results) {
      assert.ok(result.kind === "media");
      assert.equal(result.contentType, "image/webp");
      assert.equal(result.headers.Vary, "Accept");
      assert.deepEqual(result.buffer, (results[0] as typeof result).buffer);
    }
    assert.notEqual((results[0] as any).headers, (results[1] as any).headers, "callers may edit their headers");
  });
});

test("different sizes and formats are rendered separately", async () => {
  await withService(async (service, encodes) => {
    await Promise.all([
      service.transform(request("w_320/photo.jpg")),
      service.transform(request("w_160/photo.jpg")),
      service.transform(request("w_320/photo.jpg", "image/avif")),
    ]);
    assert.equal(encodes(), 3);
  });
});

test("a failed render reaches every waiting request and is not remembered", async () => {
  await withService(async (service, _encodes, publicDir) => {
    const file = join(publicDir, "late.png");
    await writeFile(file, "not an image");
    const failed = await Promise.all([1, 2].map(() => service.transform(request("w_32/late.png"))));
    assert.deepEqual(failed.map((result) => result.kind), ["error", "error"]);

    await sharp({ create: { width: 64, height: 64, channels: 3, background: "#09f" } }).png().toFile(file);
    assert.equal((await service.transform(request("w_32/late.png"))).kind, "media");
  });
});
