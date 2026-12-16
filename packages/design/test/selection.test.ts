import assert from "node:assert/strict";
import { test } from "node:test";
import { selectRange } from "../src/selection";

const ids = ["a", "b", "c", "d", "e"];

test("checks one row, or the range from the last one", () => {
  assert.deepEqual([...selectRange(ids, new Set(), "b", true)], ["b"]);
  assert.deepEqual([...selectRange(ids, new Set(["b"]), "d", true, "b")], ["b", "c", "d"]);
  assert.deepEqual([...selectRange(ids, new Set(["d"]), "b", true, "d")].sort(), ["b", "c", "d"]);
  assert.deepEqual([...selectRange(ids, new Set(ids), "e", false, "c")], ["a", "b"]);
});

test("keeps the rows of another page, and ignores an anchor that is gone", () => {
  assert.deepEqual([...selectRange(ids, new Set(["z"]), "a", true, "z")], ["z", "a"]);
});
