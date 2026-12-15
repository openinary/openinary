import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, addMonths, clampRange, endOfMonth, formatRange, isDay, monthGrid, startOfWeek, today, weekStart } from "../src/dates";

test("adds days and months across the edges", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-29", 1), "2026-03-30"); // the night the clocks change in Europe
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2028-02-29", 12), "2029-02-28");
  assert.equal(addMonths("2026-01-15", -1), "2025-12-15");
  assert.equal(endOfMonth("2028-02-10"), "2028-02-29");
});

test("today is the day of the reader, not the day in UTC", () => {
  assert.equal(today(new Date(2026, 11, 15, 0, 5)), "2026-12-15");
  assert.equal(today(new Date(2026, 11, 15, 23, 55)), "2026-12-15");
});

test("a month is six whole weeks", () => {
  const sunday = monthGrid("2026-02-14", 0);
  assert.equal(sunday[0][0], "2026-02-01");
  assert.equal(sunday.flat().length, 42);
  assert.equal(monthGrid("2026-02-14", 1)[0][0], "2026-01-26");
  assert.equal(startOfWeek("2026-12-15", 1), "2026-12-14");
});

test("reads the week from the locale", () => {
  assert.equal(weekStart("en-US"), 0);
  assert.equal(weekStart("fr"), 1);
  assert.equal(weekStart("ar-EG"), 6);
});

test("clamps a range, or drops it", () => {
  const range = { start: "2026-12-01", end: "2026-12-31" };
  assert.deepEqual(clampRange(range, "2026-12-10", "2026-12-15"), { start: "2026-12-10", end: "2026-12-15" });
  assert.equal(clampRange(range, "2027-01-01"), null);
});

test("knows a real day, and writes a range without a dash of its own", () => {
  assert.ok(isDay("2028-02-29"));
  assert.ok(!isDay("2026-02-30"));
  assert.ok(!isDay("2026-2-3"));
  assert.equal(formatRange({ start: "2026-12-09", end: "2026-12-15" }, "en-US"), "Dec 9 - 15, 2026");
  assert.equal(formatRange({ start: "2026-12-09", end: "2026-12-09" }, "en-US"), "Dec 9, 2026");
});
