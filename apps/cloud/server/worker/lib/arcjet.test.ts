import assert from "node:assert/strict";
import { isGmail, verdictOf } from "./arcjet.js";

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

// Every Gmail spelling is Gmail; other domains are left alone.
assert.equal(isGmail("joneltmp+c7uw9@gmail.com"), true);
assert.equal(isGmail("Ch.Loeabele07@GoogleMail.com"), true);
assert.equal(isGmail("john.smith@outlook.com"), false);
console.log("arcjet.test.ts ok");
