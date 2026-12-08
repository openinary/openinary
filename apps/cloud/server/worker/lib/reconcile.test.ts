import assert from "node:assert/strict";
import {
  compareCounts,
  formatReport,
  parseDay,
  utcDay,
  withinTolerance,
} from "./reconcile.js";

// Timing skew is tolerated, a real gap is not.
assert.equal(withinTolerance(100, 100), true);
assert.equal(withinTolerance(100, 90), true);
assert.equal(withinTolerance(100, 89), false);
// Large accounts get the ratio: 0.5% of 1M is 5000.
assert.equal(withinTolerance(1_000_000, 995_000), true);
assert.equal(withinTolerance(1_000_000, 994_000), false);

const day = utcDay(Date.parse("2026-12-07T13:45:00Z"));
assert.equal(day.label, "2026-12-07");
assert.equal(day.start, Date.parse("2026-12-07T00:00:00Z"));
assert.equal(day.end - day.start, 86_400_000);
assert.equal(parseDay("2026-12-07"), day.start);
assert.equal(parseDay("2026-12-7"), null);
assert.equal(parseDay("nope"), null);

// An account on only one side is still compared, against zero.
const report = compareCounts(
  "2026-12-07",
  new Map([
    ["ok", { cdn: 500, lines: 520 }],
    ["unbilled", { cdn: 300, lines: 300 }],
    ["axiom-only", { cdn: 40, lines: 40 }],
  ]),
  new Map([
    ["ok", 498],
    ["unbilled", 100],
    ["autumn-only", 25],
  ]),
);
assert.equal(report.accounts, 4);
assert.equal(report.axiomTotal, 840);
assert.equal(report.autumnTotal, 623);
assert.deepEqual(
  report.mismatches.map((m) => [m.userId, m.diff]),
  [
    ["unbilled", 200],
    ["axiom-only", 40],
    ["autumn-only", -25],
  ],
);

const text = formatReport(report, 2);
assert.match(text, /3\/4 accounts differ/);
assert.match(
  text,
  /unbilled: Axiom 300 \/ Autumn 100 \(\+200, delivered, not billed\)/,
);
assert.match(text, /and 1 more/);
assert.doesNotMatch(text, /autumn-only/);

console.log("reconcile: ok");
