import assert from "node:assert/strict";
import { test } from "node:test";
import { meterLevel } from "../src/meter-level";

test("amber from 90%, red past the limit, not at it", () => {
  assert.deepEqual(meterLevel(50, 200), { percent: 25, level: "ok" });
  assert.equal(meterLevel(89.9, 100).level, "ok");
  assert.equal(meterLevel(90, 100).level, "near");
  assert.equal(meterLevel(100, 100).level, "near");
  assert.deepEqual(meterLevel(130, 100), { percent: 100, level: "over" });
});

test("a limit of zero, a negative value", () => {
  assert.deepEqual(meterLevel(0, 0), { percent: 0, level: "ok" });
  assert.deepEqual(meterLevel(1, 0), { percent: 100, level: "over" });
  assert.deepEqual(meterLevel(-5, 100), { percent: 0, level: "ok" });
});
