import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_API_KEY_RATE_LIMIT, readApiKeyRateLimit } from "./api-key-rate-limit";

test("API_KEY_RATE_LIMIT_* override the default, 0 turns it off", () => {
  assert.deepEqual(readApiKeyRateLimit({}), DEFAULT_API_KEY_RATE_LIMIT);
  assert.deepEqual(readApiKeyRateLimit({ API_KEY_RATE_LIMIT_MAX: "5000" }), {
    enabled: true,
    maxRequests: 5000,
    timeWindow: 60_000,
  });
  assert.deepEqual(readApiKeyRateLimit({ API_KEY_RATE_LIMIT_WINDOW_MS: "1000" }), {
    enabled: true,
    maxRequests: 100,
    timeWindow: 1000,
  });
  assert.equal(readApiKeyRateLimit({ API_KEY_RATE_LIMIT_MAX: "0" }).enabled, false);
  // Invalid values keep the default.
  assert.deepEqual(
    readApiKeyRateLimit({ API_KEY_RATE_LIMIT_MAX: "lots", API_KEY_RATE_LIMIT_WINDOW_MS: "-5" }),
    DEFAULT_API_KEY_RATE_LIMIT,
  );
  assert.equal(readApiKeyRateLimit({ API_KEY_RATE_LIMIT_WINDOW_MS: "0" }).timeWindow, 60_000);
});
