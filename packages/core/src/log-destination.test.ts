import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LOG_DESTINATION_PRESETS,
  LOG_DESTINATION_PROVIDERS,
  logEndpoint,
  maskHeaderValue,
  otlpTestPayload,
  parseLogDestination,
} from "./log-destination";

const axiom = {
  name: "Axiom prod",
  provider: "axiom",
  endpoint: "https://api.axiom.co/v1/logs",
  headers: [
    { name: "Authorization", value: " Bearer xaat-123 " },
    { name: "X-Axiom-Dataset", value: "openinary" },
  ],
};

test("a complete destination parses, with values trimmed and enabled by default", () => {
  assert.deepEqual(parseLogDestination(axiom), {
    name: "Axiom prod",
    provider: "axiom",
    endpoint: "https://api.axiom.co/v1/logs",
    headers: [
      { name: "Authorization", value: "Bearer xaat-123" },
      { name: "X-Axiom-Dataset", value: "openinary" },
    ],
    enabled: true,
  });
});

test("a Collector on the local network may use plain http", () => {
  const parsed = parseLogDestination({ name: "Collector", provider: "collector", endpoint: "http://otel-collector:4318/v1/logs" });
  assert.ok(!("error" in parsed));
  assert.deepEqual(parsed.headers, []);
});

test("a preset endpoint with its <placeholders> left in is refused", () => {
  assert.equal(logEndpoint("https://otlp-gateway-<zone>.grafana.net/otlp/v1/logs"), null);
  assert.equal(logEndpoint("https://ingest.eu.signoz.cloud/<x>/v1/logs"), null);
  assert.equal(logEndpoint("ftp://example.com/v1/logs"), null);
  assert.equal(logEndpoint("https://user:pass@example.com/v1/logs"), null);
  assert.equal(logEndpoint("https://example.com/v1/logs"), "https://example.com/v1/logs");
});

test("headers: valid names, no duplicates, nothing the exporter owns, no line breaks", () => {
  const bad = (headers: unknown, message: RegExp) => {
    const result = parseLogDestination({ ...axiom, headers });
    assert.ok("error" in result, `expected an error for ${JSON.stringify(headers)}`);
    assert.match(result.error, message);
  };
  bad([{ name: "Bad Header", value: "x" }], /not a valid header name/);
  bad([{ name: "a", value: "1" }, { name: "A", value: "2" }], /listed twice/);
  bad([{ name: "Content-Type", value: "text/plain" }], /set by the exporter/);
  bad([{ name: "X-Token", value: "a\r\nInjected: 1" }], /line breaks/);
  bad([{ name: "X-Token" }], /Fill in X-Token/);
  bad("Authorization: x", /must be a list/);
  // An empty row left in the form is ignored rather than refused.
  const ok = parseLogDestination({ ...axiom, headers: [...axiom.headers, { name: "", value: "" }] });
  assert.ok(!("error" in ok) && ok.headers.length === 2);
});

test("a partial body (PATCH) keeps a header whose value is left out", () => {
  assert.deepEqual(parseLogDestination({ headers: [{ name: "Authorization" }] }, true), {
    headers: [{ name: "Authorization", value: null }],
  });
  assert.deepEqual(parseLogDestination({ enabled: false }, true), { enabled: false });
  assert.deepEqual(parseLogDestination({}, true), {});
});

test("every preset is a known provider, and its fixed endpoints are valid URLs", () => {
  for (const preset of LOG_DESTINATION_PRESETS) {
    assert.ok(LOG_DESTINATION_PROVIDERS.includes(preset.id));
    if (preset.endpoint && !preset.endpoint.includes("<")) assert.ok(logEndpoint(preset.endpoint), preset.id);
  }
});

test("stored values read back masked", () => {
  assert.equal(maskHeaderValue("Bearer xaat-abcdef123"), "••••f123");
  assert.equal(maskHeaderValue("short"), "••••");
});

test("the test payload is one OTLP JSON log record", () => {
  const payload = otlpTestPayload("openinary", 1_700_000_000_000);
  const record = payload.resourceLogs[0].scopeLogs[0].logRecords[0];
  assert.equal(record.timeUnixNano, "1700000000000000000");
  assert.equal(payload.resourceLogs[0].resource.attributes[0].value.stringValue, "openinary");
});
