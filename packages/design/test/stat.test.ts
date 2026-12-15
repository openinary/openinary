import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDelta } from "../src/format-delta";

test("sign, rounding and direction agree", () => {
  assert.deepEqual(formatDelta(0.124), { text: "+12%", direction: "up" });
  assert.deepEqual(formatDelta(-0.0312), { text: "-3.1%", direction: "down" });
  assert.deepEqual(formatDelta(0), { text: "0%", direction: "flat" });
  assert.deepEqual(formatDelta(0.0001), { text: "0%", direction: "flat" });
  assert.deepEqual(formatDelta(-0.0001), { text: "0%", direction: "flat" });
  assert.deepEqual(formatDelta(12.5), { text: "+1,250%", direction: "up" });
});

test("nothing to compare", () => {
  for (const delta of [undefined, Number.NaN, Infinity, 5 / 0]) assert.equal(formatDelta(delta), undefined);
});
