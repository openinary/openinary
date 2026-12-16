import assert from "node:assert/strict";
import { test } from "node:test";
import { splitEnd } from "../src/split-end";

test("keeps the end of a long name", () => {
  assert.deepEqual(splitEnd("summer-campaign-hero-banner.jpg", 12), ["summer-campaign-her", "o-banner.jpg"]);
});

test("leaves a short name whole", () => {
  assert.deepEqual(splitEnd("hero.jpg", 12), ["hero.jpg", ""]);
  assert.deepEqual(splitEnd("", 12), ["", ""]);
  assert.deepEqual(splitEnd("hero-banner.jpg", 0), ["hero-banner.jpg", ""]);
});

test("never cuts a character in two", () => {
  const [start, end] = splitEnd("campagne-été-👩‍👩‍👧-é.png", 6);
  assert.equal(end, "-é.png");
  assert.ok(start.endsWith("👩‍👩‍👧"));
});
