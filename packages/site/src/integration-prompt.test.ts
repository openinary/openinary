import assert from "node:assert/strict";
import { test } from "node:test";
import { integrationPrompt } from "./integration-prompt.ts";

const cloud = integrationPrompt({
  product: "cloud",
  apiBaseUrl: "https://api.example",
  deliveryBase: "https://api.example/b/b1",
  bucketId: "b1",
});
const selfHosted = integrationPrompt({
  product: "self-hosted",
  apiBaseUrl: "https://api.example",
  deliveryBase: "https://api.example/b/b1",
});

const section = (prompt: string, heading: string) => {
  const start = prompt.indexOf(`## ${heading}`);
  assert.notEqual(start, -1, heading);
  const end = prompt.indexOf("\n## ", start + 1);
  return prompt.slice(start, end === -1 ? undefined : end);
};

test("the steps that do not depend on the product are the same text", () => {
  for (const heading of ["2 - Scan, then ask once", "Guardrails"]) {
    assert.equal(section(cloud, heading), section(selfHosted, heading));
  }
});

test("each product gets its own facts", () => {
  assert.match(cloud, /Bucket id: b1/);
  assert.doesNotMatch(selfHosted, /Bucket id/);

  assert.match(cloud, /openinary\.dev\/docs\/cloud\/file-uploader\/index\.md/);
  assert.match(selfHosted, /openinary\.dev\/docs\/guides\/file-uploader\/index\.md/);

  // Cloud is behind Cloudflare, which blocks a request without a User-Agent;
  // a self-hosted instance needs the app's origin in CORS_ORIGIN instead.
  assert.match(section(cloud, "4 - The signing route"), /User-Agent/);
  assert.doesNotMatch(section(cloud, "4 - The signing route"), /CORS_ORIGIN/);
  assert.match(section(selfHosted, "4 - The signing route"), /CORS_ORIGIN/);

  // Cloud's upload token carries the folder; self-hosted posts it with the signature.
  assert.match(section(selfHosted, "6 - Verify"), /`expires`, `folder`/);
  assert.doesNotMatch(section(cloud, "6 - Verify"), /`expires`/);

  assert.match(section(cloud, "7 - Beyond this"), /This account is on Cloud/);
  assert.match(section(selfHosted, "7 - Beyond this"), /This is a self-hosted instance/);
});
