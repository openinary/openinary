import assert from "node:assert/strict";

// The modules open a (lazy) database client at import: any URL will do.
const { isAgentEmail, unclaimedDeletesAt, withoutUnclaimedHold } = await import("./agent-account.js");
const { PROVISION_LIMITS, provisionRefusal, UNCLAIMED_HOLD } = await import("./agent-provision.js");

const { ipPerHour, ipPerDay, allPerHour } = PROVISION_LIMITS;

// Under every limit: allowed.
assert.equal(provisionRefusal({ ipHour: ipPerHour - 1, ipDay: ipPerDay - 1, allHour: allPerHour - 1 }), null);
// Each limit refuses on its own.
assert.match(provisionRefusal({ ipHour: ipPerHour, ipDay: 0, allHour: 0 }) ?? "", /last hour/);
assert.match(provisionRefusal({ ipHour: 0, ipDay: ipPerDay, allHour: 0 }) ?? "", /today/);
assert.match(provisionRefusal({ ipHour: 0, ipDay: 0, allHour: allPerHour }) ?? "", /by agents/);

// Free's 512 MB minus the hold leaves 100 MB; video is held entirely.
assert.equal(UNCLAIMED_HOLD.storage_mb, 412);
assert.equal(UNCLAIMED_HOLD.video_processing_seconds, 300);

assert.equal(isAgentEmail("1f2e@agents.openinary.invalid"), true);
assert.equal(isAgentEmail("someone@agents.openinary.invalid.example.com"), false);
assert.equal(unclaimedDeletesAt(new Date("2026-12-01T00:00:00Z")).toISOString(), "2026-12-08T00:00:00.000Z");

// The hold is shown as nothing used: 1 MB real on top of 412 held reads 1 / 100.
const usage = (used: number, granted: number) => ({ granted, used, remaining: granted - used, unlimited: false, resetsAt: null });
const summary = {
  features: {
    storage_mb: usage(413, 512),
    video_processing_seconds: usage(300, 300),
    image_transformations: usage(14, 100),
  },
} as never;
const shown = withoutUnclaimedHold(summary, "1f2e@agents.openinary.invalid").features;
assert.deepEqual([shown.storage_mb.used, shown.storage_mb.granted, shown.storage_mb.remaining], [1, 100, 99]);
assert.deepEqual([shown.video_processing_seconds.used, shown.video_processing_seconds.granted], [0, 0]);
assert.equal(shown.image_transformations.used, 14);
// A claimed (or any other) account is left as is.
assert.equal(withoutUnclaimedHold(summary, "a@b.com"), summary);

console.log("agent-provision: ok");
