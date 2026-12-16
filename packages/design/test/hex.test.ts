import assert from "node:assert/strict";
import { test } from "node:test";
import { toHex } from "../src/hex";

test("reads every CSS hex form", () => {
  for (const text of ["#2257c7", "2257C7", " #2257c7 ", "#2257c780"]) assert.equal(toHex(text), "#2257C7");
  assert.equal(toHex("#fff"), "#FFFFFF");
  assert.equal(toHex("1b1f"), "#11BB11");
});

test("refuses the rest", () => {
  for (const text of ["", "#", "#12", "#12345", "#1234567", "blue", "#ggg", "##fff"]) assert.equal(toHex(text), null);
});
