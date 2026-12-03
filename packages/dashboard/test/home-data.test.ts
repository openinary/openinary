import assert from "node:assert/strict";
import { test } from "node:test";

import { actorLabel, ago, change, daySeries, eventText, fmtCount, fmtShort, niceMax, sizeParts } from "../src/v31/home/data";

const NOW = new Date(2026, 11, 3, 15, 0).getTime();
const HOUR = 3_600_000;

test("daySeries buckets into local days, today last, and sums the 30 days before", () => {
  const points = [
    { t: NOW - HOUR, n: 2 }, // today
    { t: NOW - 25 * HOUR, n: 3 }, // yesterday
    { t: NOW - 40 * 24 * HOUR, n: 7 }, // previous window
    { t: NOW - 90 * 24 * HOUR, n: 100 }, // too old
  ];
  const s = daySeries(points, 30, NOW);
  assert.equal(s.values.length, 30);
  assert.equal(s.values[29], 2);
  assert.equal(s.values[28], 3);
  assert.equal(s.total, 5);
  assert.equal(s.prev, 7);
  assert.equal(daySeries([], 30, NOW).prev, null);
});

test("change and counts", () => {
  assert.equal(change(112, 100), "+12%");
  assert.equal(change(90, 100), "-10%");
  assert.equal(change(5, null), null);
  assert.equal(fmtCount(1284), "1,284");
  assert.equal(fmtCount(70_812), "70.8K");
  assert.equal(fmtShort(3400), "3.4K");
  assert.equal(fmtShort(18_420), "18.4K");
  assert.equal(fmtShort(999), "999");
  assert.deepEqual(sizeParts(48.2 * 1024 ** 3), ["48.2", "GB"]);
  assert.deepEqual(sizeParts(0), ["0", "B"]);
  assert.equal(niceMax(5800), 6000);
  assert.equal(niceMax(0), 1);
});

test("ago reads like the prototype", () => {
  assert.equal(ago(NOW - 30_000, NOW), "Just now");
  assert.equal(ago(NOW - 12 * 60_000, NOW), "12 min ago");
  assert.equal(ago(NOW - 2 * HOUR, NOW), "2 h ago");
  assert.equal(ago(NOW - 24 * HOUR, NOW), "Yesterday");
  assert.equal(ago(new Date(2026, 11, 1, 9).getTime(), NOW), "1 Dec");
});

test("feed sentences", () => {
  assert.equal(eventText({ action: "upload", target: "campaign-2026/a.jpg", count: 12 }, "W"), "uploaded 12 files to campaign-2026");
  assert.equal(eventText({ action: "upload", target: "intro-v2.mp4", count: 1 }, "W"), "uploaded intro-v2.mp4");
  assert.equal(eventText({ action: "folder.create", target: "brand", count: 1 }, "W"), "created the folder brand");
  assert.equal(eventText({ action: "move", target: "product-shots/x.jpg", count: 1 }, "W"), "moved x.jpg to product-shots");
  assert.equal(eventText({ action: "member.join", target: "", count: 1 }, "Northwind"), "joined Northwind");
  assert.equal(actorLabel({ id: "1", name: "Lena Martin", kind: "user" }), "Lena");
  assert.equal(actorLabel({ id: null, name: "Claude Code", kind: "agent" }), "Claude Code");
});
