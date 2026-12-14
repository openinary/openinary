// Every assertion here is a billing rule. The activity tab and Autumn are fed
// from the same numbers this module produces, so a regression shows up twice:
// as a wrong invoice and as a log that contradicts it.

import assert from "node:assert/strict";
import {
  appendCapped,
  deliveryEvent,
  isDashboardTraffic,
  isDelivered,
  axiomRows,
  blockedSince,
  withoutTransform,
} from "./delivery-log.js";

// Bytes delivered, or nothing charged.
assert.equal(isDelivered(200), true);
assert.equal(isDelivered(206), true);
assert.equal(isDelivered(304), true);
assert.equal(isDelivered(402), false);
assert.equal(isDelivered(404), false);
assert.equal(isDelivered(429), false);
assert.equal(isDelivered(500), false);

const base = {
  now: 1_700_000_000_000,
  bucketId: "bkt",
  path: "photos/cat.png",
  kind: "image" as const,
};

// A cache hit is one CDN request.
const hit = deliveryEvent({ ...base, cache: "HIT", status: 200 });
assert.deepEqual({ cdn: hit.cdn, c: hit.c }, { cdn: 1, c: "HIT" });

// A container that failed delivered nothing, so it costs the customer nothing.
const failed = deliveryEvent({ ...base, cache: "MISS", status: 500 });
assert.equal(failed.cdn, 0);

// Quota refusals are logged so the customer can see them, and charged nothing.
for (const status of [402, 429, 404]) {
  const refused = deliveryEvent({ ...base, cache: "NONE", status });
  assert.equal(refused.cdn, 0, `status ${status} must not bill`);
}

// The degraded original still delivered bytes, so it costs one CDN request -
// which is exactly why it is served instead of a 402.
assert.equal(deliveryEvent({ ...base, cache: "ORIGINAL", status: 200 }).cdn, 1);

// Dashboard thumbnails are our own grid fetching itself. They must cost the
// customer nothing even on a plain cache hit, or the CDN count on the plan tab
// would exceed the sum of every line the activity tab can show.
const thumb = deliveryEvent({
  ...base,
  cache: "HIT",
  status: 200,
  quiet: true,
});
assert.equal(thumb.cdn, 0);

// While a transcode runs, core streams the untransformed original. Nobody
// asked for those - the dashboard's preload triggers them, and a fresh ETag
// per response defeats revalidation - so they are quiet: PostHog keeps them,
// the customer's tab never shows them, and they cost nothing.
const encoding = deliveryEvent({
  ...base,
  kind: "video",
  cache: "ORIGINAL",
  status: 200,
  quiet: true,
});
assert.deepEqual({ cdn: encoding.cdn, c: encoding.c }, { cdn: 0, c: "ORIGINAL" });

// Paths are truncated so 500 rows stay inside one storage value.
const long = deliveryEvent({
  ...base,
  path: "a".repeat(400),
  cache: "HIT",
  status: 200,
});
assert.equal(long.p.length, 120);

// The ring drops from the front, keeping the newest.
let ring: number[] = [];
for (let i = 0; i < 5; i++) ring = appendCapped(ring, i, 3);
assert.deepEqual(ring, [2, 3, 4]);

// OTLP: int64 fields are strings in proto3's JSON mapping, and a receiver that
// gets a bare number drops the attribute.
// Axiom rows: one per event, named columns, ids stable across a resend.
const thumbQuiet = deliveryEvent({ ...base, cache: "HIT", status: 200, quiet: true });
const rows = axiomRows("user_1", 42, [hit, failed], [thumbQuiet]);
assert.equal(rows.length, 3);
assert.equal(rows[0]._time, "2023-11-14T22:13:20.000Z");
assert.deepEqual(
  rows.map((r) => [r.event_id, r.level, r.cdn_requests, r.quiet]),
  [
    ["42-p0", "info", 1, false],
    ["42-p1", "error", 0, false],
    ["42-q0", "info", 0, true],
  ],
);
assert.equal(rows[0].user_id, "user_1");
assert.deepEqual(axiomRows("user_1", 42, [hit, failed], [thumbQuiet]), rows);

// The transform reaches Axiom, never storage.
const sized = deliveryEvent({ ...base, cache: "MISS", status: 202, transform: "w_400,c_fill" });
assert.equal(axiomRows("u", 1, [sized], [])[0].transform, "w_400,c_fill");
assert.equal("transform" in rows[0], false);
assert.deepEqual(withoutTransform([sized]), [deliveryEvent({ ...base, cache: "MISS", status: 202 })]);
// A quiet row never carries a charge, even from an event that claims one
// (an outbox entry written by an older build).
assert.equal(axiomRows("u", 1, [], [hit])[0].cdn_requests, 0);

// Our own dashboard looking at an asset is not a public delivery. Origin comes
// from @openinary/ui's fetches, Referer from the <img> the details panel
// renders - and the Referer is a full page URL, so only its origin may be
// compared.
const DASH = "https://app.openinary.dev";
assert.equal(isDashboardTraffic(DASH, null, DASH), true);
assert.equal(isDashboardTraffic(null, `${DASH}/?asset=hero.jpg`, DASH), true);
// A customer's site is what this must never catch: their traffic is the
// traffic they are billed for, and the one thing "serve your first request"
// is waiting to see.
assert.equal(isDashboardTraffic("https://shop.example.com", null, DASH), false);
// A prefix of our origin is a different origin - app.openinary.dev.evil.com
// must not buy free delivery.
assert.equal(
  isDashboardTraffic("https://app.openinary.dev.evil.com", null, DASH),
  false,
);
// Nothing to compare against, or nothing comparable: bill it, which is what
// happened before any of this existed.
assert.equal(isDashboardTraffic(null, null, DASH), false);
assert.equal(isDashboardTraffic(DASH, null, undefined), false);
assert.equal(isDashboardTraffic("null", null, DASH), false);

console.log("delivery-log: ok");

// The run of quota refusals the dashboard's bar counts from: opened by the
// first 402, kept by later ones and by other failures, closed by a delivery.
{
  const at = (t: number, s: number, cdn: 0 | 1 = 0) => ({ t, s, cdn });
  assert.equal(blockedSince(null, at(10, 402)), 10);
  assert.equal(blockedSince(10, at(20, 402)), 10);
  assert.equal(blockedSince(10, at(30, 404)), 10);
  assert.equal(blockedSince(10, at(40, 200, 1)), null);
  assert.equal(blockedSince(null, at(50, 404)), null);
}
