import assert from "node:assert/strict";
import {
  activityFilters,
  csvCell,
  csvRow,
  decodeCursor,
  deliveriesApl,
  encodeCursor,
  periodRange,
  toPage,
} from "./activity-query.js";

// Filters: defaults, and nothing that could leave an APL string gets through.
assert.deepEqual(activityFilters.parse({}), {
  period: "24h",
  status: "any",
  cache: null,
  bucketId: null,
  search: null,
});
for (const search of ['a"b', "a\\b", "a\nb", "x".repeat(121)]) {
  assert.equal(activityFilters.safeParse({ search }).success, false, search);
}
assert.equal(
  activityFilters.safeParse({ bucketId: 'b" or 1==1' }).success,
  false,
);
assert.equal(activityFilters.safeParse({ period: "1y" }).success, false);
assert.equal(
  activityFilters.parse({ search: "  w_300,h_200/photo.jpg " }).search,
  "w_300,h_200/photo.jpg",
);

// Cursor: round trip, and anything else reads as "first page".
const cursor = { t: 1_765_000_000_000, id: "1765000000000-p3" };
assert.deepEqual(decodeCursor(encodeCursor(cursor)), cursor);
assert.equal(decodeCursor(null), null);
assert.equal(decodeCursor("not base64 !"), null);
assert.equal(decodeCursor(btoa(JSON.stringify([1, 'x" or true']))), null);
assert.equal(decodeCursor(btoa(JSON.stringify(["1", "1-p1"]))), null);

// Period ranges.
const now = Date.parse("2026-12-08T12:00:00Z");
assert.deepEqual(periodRange("7d", now), {
  start: now - 7 * 86_400_000,
  end: now,
});

// The query: scoped to the account, filters applied, cursor and limit.
const apl = deliveriesApl({
  dataset: "openinary-deliveries",
  userId: "acct_1",
  filters: activityFilters.parse({
    status: "5xx",
    cache: "MISS",
    bucketId: "b1",
    search: "photo",
  }),
  range: periodRange("24h", now),
  cursor,
  take: 101,
});
assert.match(apl, /^\['openinary-deliveries'\]/);
assert.match(apl, /user_id == "acct_1" and quiet == false/);
assert.match(apl, /status >= 500/);
assert.match(apl, /cache == "MISS"/);
assert.match(apl, /bucket_id == "b1"/);
assert.match(apl, /path contains "photo"/);
assert.match(apl, /event_id < "1765000000000-p3"/);
assert.match(apl, /take 101/);
assert.throws(() =>
  deliveriesApl({
    dataset: "d",
    userId: 'x" or true',
    filters: activityFilters.parse({}),
    range: periodRange("24h", now),
    cursor: null,
    take: 10,
  }),
);
const plain = deliveriesApl({
  dataset: "d",
  userId: "u",
  filters: activityFilters.parse({ status: "ok" }),
  range: periodRange("24h", now),
  cursor: null,
  take: 10,
});
assert.match(plain, /status < 400/);
assert.doesNotMatch(plain, /cache ==|bucket_id ==|contains|event_id </);

// Pages: duplicates from an outbox resend dropped, next cursor only when there is more.
const row = (i: number, id = `${1000 - i}-p${i}`) => ({
  _time: new Date(1000 - i).toISOString(),
  event_id: id,
  bucket_id: "b1",
  path: "photo.jpg",
  kind: "image",
  cache: "HIT",
  status: 200,
  cdn_requests: 1,
});
const rows = [row(0), row(0), row(1), row(2)];
const page = toPage(rows, 2);
assert.equal(page.deliveries.length, 2);
assert.deepEqual(
  page.deliveries.map((d) => d.id),
  ["1000-p0", "999-p1"],
);
assert.deepEqual(decodeCursor(page.nextCursor), { t: 999, id: "999-p1" });
assert.equal(toPage(rows, 3).nextCursor, null);

// CSV: quoting and formula neutralising.
assert.equal(csvCell("plain"), "plain");
assert.equal(csvCell('a,"b"'), '"a,""b"""');
assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
assert.equal(csvCell("-1+1"), "'-1+1");
assert.equal(csvCell(404), "404");
assert.equal(
  csvRow(page.deliveries[0] as (typeof page.deliveries)[number], () => "Photos, main"),
  `1970-01-01T00:00:01.000Z,200,/t/photo.jpg,b1,"Photos, main",image,HIT,1,1000-p0`,
);

console.log("activity-query: ok");
