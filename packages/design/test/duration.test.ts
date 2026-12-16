import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDuration } from "../src/duration";

test("writes a duration as a player does", () => {
  assert.equal(formatDuration(0), "0:00");
  assert.equal(formatDuration(41.6), "0:42");
  assert.equal(formatDuration(59.7), "1:00");
  assert.equal(formatDuration(3725), "1:02:05");
  assert.equal(formatDuration(Number.NaN), "0:00");
});
