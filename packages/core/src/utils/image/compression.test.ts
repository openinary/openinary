import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import sharp from "sharp";
import { enginePathsIn } from "../../config/paths";
import { splitTransformPath } from "../../url/grammar";
import { TransformService } from "../../services/transform.service";

test("f_jpg puts transparent pixels on the b_ color, white by default", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jpeg-bg-"));
  try {
    await mkdir(join(dir, "public"), { recursive: true });
    const clear = { r: 0, g: 0, b: 0, alpha: 0 };
    await writeFile(
      join(dir, "public", "clear.png"),
      await sharp({ create: { width: 20, height: 20, channels: 4, background: clear } }).png().toBuffer(),
    );
    const service = new TransformService(null, {} as any, enginePathsIn(dir));
    const corner = async (path: string) => {
      const { buffer } = await service.transform({ ...splitTransformPath(path.replace(/^\/t\//, "")), userAgent: "", acceptHeader: "image/jpeg" });
      const { data } = await sharp(buffer!).raw().toBuffer({ resolveWithObject: true });
      return [...data.subarray(0, 3)];
    };
    assert.ok((await corner("/t/f_jpg/clear.png")).every((v) => v > 245));
    const [r, g, b] = await corner("/t/f_jpg,b_rgb:ff0000/clear.png");
    assert.ok(r > 245 && g < 10 && b < 10, `${[r, g, b]}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a source over 5 MB keeps the w_ the URL asked for", async () => {
  const dir = await mkdtemp(join(tmpdir(), "big-w-"));
  try {
    await mkdir(join(dir, "public"), { recursive: true });
    // Random noise so the PNG stays above 5 MB.
    const raw = Buffer.alloc(1600 * 1600 * 3);
    for (let i = 0; i < raw.length; i++) raw[i] = (Math.random() * 256) | 0;
    await writeFile(
      join(dir, "public", "big.png"),
      await sharp(raw, { raw: { width: 1600, height: 1600, channels: 3 } }).resize(2600).png({ compressionLevel: 0 }).toBuffer(),
    );
    const service = new TransformService(null, {} as any, enginePathsIn(dir));
    const { buffer } = await service.transform({ ...splitTransformPath("w_2400/big.png"), userAgent: "", acceptHeader: "image/png" });
    assert.equal((await sharp(buffer!).metadata()).width, 2400);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
