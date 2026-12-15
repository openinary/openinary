import assert from "node:assert/strict";
import { test } from "node:test";
import { findOption, flatten, isGrouped } from "../src/option";

const flat = [{ value: 1, label: "One" }, { value: 2, label: "Two" }];
const groups = [{ label: "Odd", items: [flat[0]] }, { label: "Even", items: [flat[1]] }];

test("groups and flat lists hold the same options", () => {
  assert.equal(isGrouped(flat), false);
  assert.equal(isGrouped(groups), true);
  assert.equal(isGrouped([]), false);
  assert.deepEqual(flatten(groups), flat);
  assert.equal(findOption(groups, 2).label, "Two");
});

test("a value that left the list shows itself", () => {
  assert.deepEqual(findOption(flat, 7), { value: 7, label: "7" });
});
