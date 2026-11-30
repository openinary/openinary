import assert from "node:assert/strict";
import { test } from "node:test";
import { parseChangelog } from "./changelog.ts";

test("reads each <Update>, whatever the order of its attributes", () => {
  const entries = parseChangelog(`
<Update label="November 25, 2026" description="v0.10.0" tags={["Feature", "Fix"]}>
  ## New features
</Update>

<Update tags={["Improvement"]} description="v0.9.0" label="November 16, 2026">
Body
</Update>`);
  assert.deepEqual(entries, [
    { date: "November 25, 2026", version: "v0.10.0", tags: ["Feature", "Fix"], body: "## New features" },
    { date: "November 16, 2026", version: "v0.9.0", tags: ["Improvement"], body: "Body" },
  ]);
});
