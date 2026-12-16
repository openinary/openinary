import assert from "node:assert/strict";
import { test } from "node:test";
import { initials } from "../src/initials";

test("initials", () => {
  for (const [name, want] of [
    ["Marketing assets", "MA"],
    ["Acme Inc. Paris Studio", "AS"],
    ["acme", "A"],
    ["dev.team@example.com", "D"],
    ["  élodie  ", "É"],
    ["東京 支店", "東支"],
    ["🚀", ""],
    ["", ""],
  ])
    assert.equal(initials(name), want, name);
});
