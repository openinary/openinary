import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryTarget, MAX_TRANSFORM_GROUPS, parseParams, splitTransformPath } from "./grammar";
import { legacyCloudParams, sortedKey } from "./cache-key";

// A face-cropped avatar, then a round thumbnail with a badge overlaid on it.
const CHAINED =
  "w_360,h_360,c_fill,g_face,f_auto/w_120,h_120,c_thumb,r_60,l_badge.png,lw_50,lx_36,ly_70";

test("consecutive transform segments chain, the file name is never one", () => {
  assert.deepEqual(splitTransformPath(`${CHAINED}/classes/a.jpg`), {
    transform: CHAINED,
    filePath: "classes/a.jpg",
  });
  assert.deepEqual(splitTransformPath("w_100/w_50/h_20/a.jpg"), {
    transform: "w_100/w_50/h_20",
    filePath: "a.jpg",
  });
  // A last segment that parses as a transform is still the file.
  assert.deepEqual(splitTransformPath("w_100/w_50"), { transform: "w_100", filePath: "w_50" });
  // A folder after the transform stays a folder.
  assert.deepEqual(splitTransformPath("w_100/w_photos/a.jpg"), {
    transform: "w_100",
    filePath: "w_photos/a.jpg",
  });
});

test("a chain parses to the last group, earlier groups in chain", () => {
  assert.deepEqual(parseParams(`/t/${CHAINED}/a.jpg`), {
    width: 120,
    height: 120,
    crop: "crop",
    radius: "60",
    overlayPath: "badge.png",
    overlayWidth: 50,
    overlayXOffset: 36,
    overlayYOffset: 70,
    // f_auto applies to the final encode wherever it is written.
    format: "auto",
    chain: [{ width: 360, height: 360, crop: "fill", gravity: "face" }],
  });
});

test("output keys are hoisted, the last group naming one wins", () => {
  assert.deepEqual(parseParams("/t/w_100,f_png,q_50/w_50,f_webp/a.jpg"), {
    width: 50,
    format: "webp",
    quality: 50,
    chain: [{ width: 100 }],
  });
  // d_ is split off like on a single group.
  const target = deliveryTarget("w_100,d_avatar.png/w_50/a.jpg");
  assert.equal(target.defaultImage, "avatar.png");
  assert.deepEqual(target.params, { width: 50, chain: [{ width: 100 }] });
});

test("a chain of output keys only is the single group it amounts to", () => {
  assert.deepEqual(parseParams("/t/f_auto/w_50/a.jpg"), { width: 50, format: "auto" });
  assert.equal(
    sortedKey("a.jpg", parseParams("/t/f_webp/w_50/a.jpg")),
    sortedKey("a.jpg", parseParams("/t/w_50,f_webp/a.jpg")),
  );
});

test("a last group of output keys only folds into the group before it", () => {
  assert.deepEqual(parseParams("/t/w_100/f_webp,q_50/a.jpg"), { width: 100, format: "webp", quality: 50 });
  assert.equal(
    sortedKey("a.jpg", parseParams("/t/w_100/f_webp/a.jpg")),
    sortedKey("a.jpg", parseParams("/t/w_100,f_webp/a.jpg")),
  );
  assert.deepEqual(parseParams("/t/w_200/w_100/f_png/a.jpg"), {
    width: 100,
    format: "png",
    chain: [{ width: 200 }],
  });
  assert.deepEqual(parseParams("/t/w_100/a_ignore/a.jpg"), { width: 100, ignoreOrientation: true });
});

test("pair order within a chained group does not change the cache key", () => {
  assert.equal(
    sortedKey("a.jpg", parseParams("/t/w_100,h_50,c_fill/w_10/a.jpg")),
    sortedKey("a.jpg", parseParams("/t/c_fill,h_50,w_100/w_10/a.jpg")),
  );
});

test("a_ignore anywhere goes to the pass that reads the original", () => {
  assert.deepEqual(parseParams("/t/w_100/w_50,a_ignore/a.jpg"), {
    width: 50,
    chain: [{ width: 100, ignoreOrientation: true }],
  });
});

test("a single group parses exactly as before (no chain key)", () => {
  assert.equal("chain" in parseParams("/t/w_100,h_50/a.jpg"), false);
});

test("chains get their own cache key, distinct per group order", () => {
  const a = sortedKey("a.jpg", parseParams("/t/w_100/w_50/a.jpg"));
  const b = sortedKey("a.jpg", parseParams("/t/w_50/w_100/a.jpg"));
  const single = sortedKey("a.jpg", parseParams("/t/w_50/a.jpg"));
  assert.notEqual(a, b);
  assert.notEqual(a, single);
});

test("more groups than MAX_TRANSFORM_GROUPS are refused", () => {
  const ok = Array.from({ length: MAX_TRANSFORM_GROUPS }, (_, i) => `w_${i + 1}`).join("/");
  assert.doesNotThrow(() => parseParams(`/t/${ok}/a.jpg`));
  assert.throws(() => parseParams(`/t/${ok}/w_99/a.jpg`), /chained/);
});

test("Cloud keys: a chain adds its earlier groups, a single group is unchanged", () => {
  assert.deepEqual(legacyCloudParams("/t/w_500,q_80/f"), { quality: "80", width: "500" });
  assert.deepEqual(legacyCloudParams(`/t/${CHAINED}/f`), {
    radius: "60",
    overlayPath: "badge.png",
    overlayWidth: "50",
    overlayXOffset: "36",
    overlayYOffset: "70",
    width: "120",
    height: "120",
    resize: "120x120",
    crop: "crop",
    format: "auto",
    chain: "w_360,h_360,c_fill,g_face",
  });
  // f_/q_/d_ stay out of the chain string; groups left empty are dropped.
  assert.deepEqual(legacyCloudParams("/t/f_auto,d_x.png/w_50/f"), { width: "50", format: "auto" });
  assert.notDeepEqual(legacyCloudParams("/t/w_100/w_50/f"), legacyCloudParams("/t/w_50/f"));
});
