// Self-check for home-3: competitor bills and the guided agent. Run: pnpm --filter marketing test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { requests } from "../lib/agent-script.ts";
import { ourCost, quotes } from "../lib/provider-costs.ts";

const month = { deliveredGb: 250, storedGb: 25, newVersions: 10_000 };
const usd = Object.fromEntries(quotes(month).map((q) => [q.slug, q.usd]));
assert.equal(usd.cloudinary, 224); // 250 + 25 + 10 = 285 credits, past Plus
assert.equal(usd.imagekit, 89 + 25 * 0.45); // Pro beats Lite here
assert.equal(usd.imgix, 62.5); // 300 credits, Basic
assert.equal(usd.uploadcare, 66 + 225 * 0.35 + 15 * 0.35);
assert.ok(Math.abs(ourCost(month) - 10.49) < 0.02, String(ourCost(month)));
assert.equal(quotes({ deliveredGb: 1000, storedGb: 100, newVersions: 10_000 })[0].usd, null);
// We are not always the cheapest, and the numbers must be free to say so.
const churn = { deliveredGb: 25, storedGb: 2.5, newVersions: 250_000 };
assert.ok(quotes(churn).find((q) => q.slug === "imagekit").usd < ourCost(churn));

// Every guided request acts on files the demo workspace has, and nothing is deleted without a question.
const workspace = readFileSync(new URL("../../cloud/web/src/demo/workspace.ts", import.meta.url), "utf8");
for (const [id, r] of Object.entries(requests)) {
  for (const s of r.steps) if (s.path && s.do !== "folder") assert.ok(workspace.includes(`file("${s.path}"`), `${id}: ${s.path}`);
  assert.equal(r.steps.some((s) => s.do === "delete"), !!r.confirm, id);
  if (r.url) assert.ok(r.url.startsWith("https://cdn.openinary.dev/b/media/t/"), id);
}
console.log("home-3-check: ok");
