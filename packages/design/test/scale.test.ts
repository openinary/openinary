import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBucket, labelled, numbers, ticks } from "../src/scale";

test("ticks are round, start at 0 and cover the highest value", () => {
  assert.deepEqual(ticks(100), [0, 25, 50, 75, 100]);
  assert.deepEqual(ticks(101), [0, 50, 100, 150]);
  assert.deepEqual(ticks(8_432), [0, 2500, 5000, 7500, 10_000]);
  assert.deepEqual(ticks(0.3, { count: 3 }), [0, 0.1, 0.2, 0.3]);
  for (const max of [0.0007, 1, 3.2, 999, 1_234_567, 9.9e12]) {
    const t = ticks(max);
    assert.ok(t.at(-1)! >= max && t.length <= 6 && t.length >= 2, `${max}: ${t}`);
  }
});

test("a count never shows a half", () => {
  assert.deepEqual(ticks(1, { whole: true }), [0, 1]);
  assert.deepEqual(ticks(3, { whole: true }), [0, 1, 2, 3]);
  assert.deepEqual(ticks(9, { whole: true }), [0, 3, 6, 9]);
});

test("nothing to draw still gives an axis", () => {
  for (const max of [0, -4, Number.NaN, Infinity]) assert.deepEqual(ticks(max), [0, 1]);
});

test("labels both ends", () => {
  assert.deepEqual(labelled(3), [0, 1, 2]);
  assert.deepEqual(labelled(30), [0, 7, 15, 22, 29]);
  assert.deepEqual(labelled(0), []);
});

test("writes a bucket as it was sent, whatever the zone", () => {
  assert.equal(formatBucket("2026-12-15", "en-US"), "Dec 15");
  assert.equal(formatBucket("2026-12-15", "en-US", true), "Tue, Dec 15");
  assert.equal(formatBucket("2026-12", "en-US", true), "December 2026");
  assert.match(formatBucket("2026-12-15T14:00", "en-US"), /^2:00\sPM$/);
  assert.equal(formatBucket("Week 3", "en-US"), "Week 3");
});

test("shortens the axis, never the value", () => {
  const { full, axis } = numbers("en-US");
  assert.equal(axis(2500, 7500), "2.5K");
  assert.equal(axis(20_000, 80_000), "20K");
  assert.equal(full(21_408), "21,408");
  assert.equal(numbers("en-US", { style: "currency", currency: "USD" }).axis(20_000, 20_000), "$20K");
  assert.equal(numbers("en-US", { style: "currency", currency: "USD" }).axis(500, 500), "$500");
});
