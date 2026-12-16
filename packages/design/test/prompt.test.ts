import assert from "node:assert/strict";
import { test } from "node:test";
import { promptLinks } from "../src/prompt-links.ts";

test("a prompt is escaped in its links", () => {
  const [claude, cursor] = promptLinks("Use w_800 & q_80?\nÉté #1", ["claude", "cursor"]);
  assert.equal(new URL(claude!.href).searchParams.get("q"), "Use w_800 & q_80?\nÉté #1");
  assert.equal(new URL(cursor!.href).searchParams.get("text"), "Use w_800 & q_80?\nÉté #1");
});

test("a prompt too long for a link has none", () => {
  assert.equal(promptLinks("a".repeat(9000), ["claude", "chatgpt", "cursor"]).length, 0);
  // Three bytes a letter once escaped: the length of the link counts.
  assert.equal(promptLinks("é".repeat(1500), ["claude"]).length, 0);
});
