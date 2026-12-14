import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { splitTransformPath } from "../url/grammar";
import { TransformService } from "./transform.service";
import { enginePathsIn } from "../config/paths";

const queue: any = {
  getJobByPath: async () => undefined,
  estimate: async () => ({}),
  enqueueTransform: async () => "job-1",
  resetJob: async () => {},
};

/** A service over a public folder holding a 200x100 image, red left, blue right. */
async function withService(run: (service: TransformService, dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "chained-"));
  try {
    await mkdir(join(dir, "public"));
    const red = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#ff0000" } }).png().toBuffer();
    await sharp({ create: { width: 200, height: 100, channels: 3, background: "#0000ff" } })
      .composite([{ input: red, left: 0, top: 0 }])
      .png()
      .toFile(join(dir, "public", "split.png"));
    await sharp({ create: { width: 8, height: 8, channels: 3, background: "#00ff00" } })
      .png()
      .toFile(join(dir, "public", "icon.png"));
    await run(new TransformService(null, queue, enginePathsIn(dir)), dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const pixel = async (buffer: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(buffer).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
};

const render = async (service: TransformService, path: string) => {
  const result = await service.transform({ ...splitTransformPath(path), userAgent: "" });
  assert.equal(result.kind, "media", JSON.stringify(result));
  assert.ok(result.kind === "media" && result.buffer);
  return result.buffer;
};

test("each group applies to the previous group's output", async () => {
  await withService(async (service) => {
    // Crop the red half first, then shrink: all red.
    const chained = await render(service, "w_100,h_100,c_fill,g_west/w_10,h_10,c_fill,f_png/split.png");
    assert.deepEqual(await sharp(chained).metadata().then((m) => [m.width, m.height, m.format]), [10, 10, "png"]);
    assert.deepEqual(await pixel(chained, 9, 5), [255, 0, 0]);
    // The last group alone crops the center: half blue.
    const single = await render(service, "w_10,h_10,c_fill,f_png/split.png");
    assert.deepEqual(await pixel(single, 9, 5), [0, 0, 255]);
  });
});

test("a typical avatar chain renders: fill, then thumb with round corners and an overlay", async () => {
  await withService(async (service) => {
    const out = await render(
      service,
      "w_360,h_360,c_fill,g_face,f_auto/w_120,h_120,c_thumb,r_60,l_icon.png,lw_20,lx_50,ly_50,lo_100/split.png",
    );
    const meta = await sharp(out).metadata();
    assert.deepEqual([meta.width, meta.height], [120, 120]);
    // f_auto picks a lossy format: near enough to pure green.
    const [r, g, b] = await pixel(out, 60, 60);
    assert.ok(r < 20 && g > 235 && b < 20, `the overlay is drawn on the final pass, got ${[r, g, b]}`);
  });
});

test("intermediate files are cleaned up and the derivative is cached under the chain", async () => {
  await withService(async (service, dir) => {
    await render(service, "w_100,h_100,c_fill/w_10,f_png/split.png");
    const temp = await readdir(join(dir, "temp")).catch(() => []);
    assert.deepEqual(temp.filter((f) => f.endsWith("-chain.png")), []);
    // A second request is served from cache.
    const again = await service.transform({ ...splitTransformPath("w_100,h_100,c_fill/w_10,f_png/split.png"), userAgent: "" });
    assert.ok(again.kind === "media");
  });
});

test("a missing overlay in an earlier group is a 400", async () => {
  await withService(async (service) => {
    const result = await service.transform({ ...splitTransformPath("w_50,l_nope.png/w_10/split.png"), userAgent: "" });
    assert.equal(result.kind, "error");
    assert.equal(result.kind === "error" && result.status, 400);
  });
});

test("chains on a video are refused with a 400", async () => {
  await withService(async (service, dir) => {
    await sharp({ create: { width: 2, height: 2, channels: 3, background: "#000" } }).png().toFile(join(dir, "public", "clip.mp4"));
    const result = await service.transform({ ...splitTransformPath("w_100/w_50/clip.mp4"), userAgent: "" });
    assert.equal(result.kind, "error");
    assert.equal(result.kind === "error" && result.status, 400);
  });
});

test("a size set in an earlier group is not capped like an unsized delivery", async () => {
  const dir = await mkdtemp(join(tmpdir(), "chained-big-"));
  try {
    await mkdir(join(dir, "public"));
    // Noise: its PNG intermediate is far above the 5MB "very large" mark.
    const width = 2400;
    const height = 1600;
    await sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } })
      .jpeg({ quality: 90 })
      .toFile(join(dir, "public", "noise.jpg"));
    const service = new TransformService(null, queue, enginePathsIn(dir));
    const out = await render(service, "w_2400,h_1600,c_fill/e_negate,f_jpg/noise.jpg");
    const meta = await sharp(out).metadata();
    assert.deepEqual([meta.width, meta.height], [2400, 1600]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
