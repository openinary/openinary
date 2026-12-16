import assert from "node:assert/strict";
import { test } from "node:test";

import { limitPercent, tightestLimit } from "@/lib/usage";

const b = (used: number, granted: number) => ({ used, granted, unlimited: false, resetsAt: null });
const free = (features: Record<string, ReturnType<typeof b>>) => ({ planId: "free", features });
const idOf = (usage: Parameters<typeof tightestLimit>[0]) => tightestLimit(usage)?.feature.id;

test("nothing under 90%, nor on pay as you go", () => {
  assert.equal(tightestLimit(undefined), null);
  assert.equal(tightestLimit(free({ image_transformations: b(89, 100) })), null);
  assert.equal(tightestLimit({ planId: "early_access", features: { cdn_requests: b(9000, 5000) } }), null);
});

test("warns from 90%, and names the limit that is used up", () => {
  assert.equal(idOf(free({ image_transformations: b(90, 100) })), "image_transformations");
  assert.equal(idOf(free({ image_transformations: b(100, 100), cdn_requests: b(4700, 5000) })), "image_transformations");
});

test("files not loading wins over any other limit", () => {
  assert.equal(idOf(free({ image_transformations: b(300, 100), cdn_requests: b(5000, 5000) })), "cdn_requests");
});

test("never reads 100% before the allowance is used up", () => {
  assert.equal(limitPercent(0.998), "99%");
  assert.equal(limitPercent(1.2), "100%");
});
