import assert from "node:assert/strict";
import { gmailBase, verdictOf } from "./arcjet.js";

const email = (state: string, conclusion: string, emailTypes: string[]) => ({
  state,
  conclusion,
  reason: { type: "EMAIL", emailTypes },
});

// Dry run reports what it found but never refuses.
assert.deepEqual(verdictOf([email("DRY_RUN", "DENY", ["DISPOSABLE"])]), {
  deny: false,
  types: ["DISPOSABLE"],
});
// Live refuses.
assert.deepEqual(verdictOf([email("RUN", "DENY", ["NO_MX_RECORDS"])]), {
  deny: true,
  types: ["NO_MX_RECORDS"],
});
// A clean address, or no email rule at all, passes.
assert.deepEqual(verdictOf([email("RUN", "ALLOW", [])]), { deny: false, types: [] });
assert.deepEqual(verdictOf([{ state: "RUN", conclusion: "DENY", reason: { type: "BOT" } }]), {
  deny: false,
  types: [],
});

// Gmail spellings that reach one inbox share a base; other domains are left alone.
assert.deepEqual(gmailBase("joneltmp+c7uw9@gmail.com"), { local: "joneltmp", tagged: true });
assert.deepEqual(gmailBase("J.Onel.Tmp@GoogleMail.com"), { local: "joneltmp", tagged: false });
assert.equal(gmailBase("john.smith@outlook.com"), null);
console.log("arcjet.test.ts ok");
