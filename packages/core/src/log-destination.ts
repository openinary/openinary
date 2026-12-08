// Log destinations: where a self-hosted instance sends one log record per
// delivery, chosen from the dashboard. Every destination speaks the same
// convention, OTLP/HTTP (OpenTelemetry's wire protocol), the way every
// storage provider speaks S3. A destination is therefore only an endpoint
// and the headers that authenticate to it: nothing here knows any vendor
// beyond the presets below, which are pre-filled forms, not integrations.
//
// Pure, so the API (validation) and the dashboard (the form) share it.

/**
 * A header the provider expects. `placeholder` is what goes in the field
 * before the user types; `optional` headers may be left empty.
 */
export type LogHeaderTemplate = {
  name: string;
  placeholder: string;
  optional?: boolean;
  hint?: string;
};

export type LogDestinationPreset = {
  id: LogDestinationProvider;
  label: string;
  /** The OTLP/HTTP logs URL, with <placeholders> for what differs per account. */
  endpoint: string;
  endpointHint?: string;
  headers: LogHeaderTemplate[];
  /** Where the provider documents its OTLP endpoint and keys. */
  docs?: string;
};

export const LOG_DESTINATION_PROVIDERS = [
  "otlp",
  "collector",
  "axiom",
  "betterstack",
  "grafana",
  "honeycomb",
  "newrelic",
  "posthog",
  "signoz",
] as const;

export type LogDestinationProvider = (typeof LOG_DESTINATION_PROVIDERS)[number];

/**
 * Starting points for the form. Endpoints and header names follow each
 * provider's OTLP/HTTP documentation; everything stays editable, so a
 * provider changing its hostnames needs no release.
 */
export const LOG_DESTINATION_PRESETS: LogDestinationPreset[] = [
  {
    id: "otlp",
    label: "Any OTLP endpoint",
    endpoint: "",
    endpointHint: "The full logs URL, usually ending in /v1/logs.",
    headers: [],
  },
  {
    id: "collector",
    label: "OpenTelemetry Collector",
    endpoint: "http://otel-collector:4318/v1/logs",
    endpointHint: "Your Collector's OTLP/HTTP receiver. It can forward to several backends at once.",
    headers: [],
    docs: "https://opentelemetry.io/docs/collector/",
  },
  {
    id: "axiom",
    label: "Axiom",
    endpoint: "https://api.axiom.co/v1/logs",
    endpointHint: "Use your organization's regional API host if it isn't in the US.",
    headers: [
      { name: "Authorization", placeholder: "Bearer xaat-…", hint: "An API token with ingest on the dataset." },
      { name: "X-Axiom-Dataset", placeholder: "openinary" },
    ],
    docs: "https://axiom.co/docs/send-data/opentelemetry",
  },
  {
    id: "betterstack",
    label: "Better Stack",
    endpoint: "https://<ingesting-host>/v1/logs",
    endpointHint: "The ingesting host shown on your OpenTelemetry source.",
    headers: [{ name: "Authorization", placeholder: "Bearer <source token>" }],
    docs: "https://betterstack.com/docs/logs/open-telemetry/",
  },
  {
    id: "grafana",
    label: "Grafana Cloud",
    endpoint: "https://otlp-gateway-<zone>.grafana.net/otlp/v1/logs",
    endpointHint: "Shown under your stack's OpenTelemetry tile.",
    headers: [
      {
        name: "Authorization",
        placeholder: "Basic <base64 of instanceId:token>",
        hint: "Grafana shows this value ready to paste when it creates the token.",
      },
    ],
    docs: "https://grafana.com/docs/grafana-cloud/send-data/otlp/send-data-otlp/",
  },
  {
    id: "honeycomb",
    label: "Honeycomb",
    endpoint: "https://api.honeycomb.io/v1/logs",
    endpointHint: "https://api.eu1.honeycomb.io/v1/logs for an EU team.",
    headers: [
      { name: "x-honeycomb-team", placeholder: "<ingest API key>" },
      { name: "x-honeycomb-dataset", placeholder: "openinary-logs", optional: true },
    ],
    docs: "https://docs.honeycomb.io/send-data/opentelemetry/",
  },
  {
    id: "newrelic",
    label: "New Relic",
    endpoint: "https://otlp.nr-data.net/v1/logs",
    endpointHint: "https://otlp.eu01.nr-data.net/v1/logs for an EU account.",
    headers: [{ name: "api-key", placeholder: "<license key>" }],
    docs: "https://docs.newrelic.com/docs/opentelemetry/best-practices/opentelemetry-otlp/",
  },
  {
    id: "posthog",
    label: "PostHog",
    endpoint: "https://eu.i.posthog.com/i/v1/logs",
    endpointHint: "https://us.i.posthog.com/i/v1/logs for a US project.",
    headers: [{ name: "Authorization", placeholder: "Bearer phc_…", hint: "The project token." }],
    docs: "https://posthog.com/docs/logs",
  },
  {
    id: "signoz",
    label: "SigNoz Cloud",
    endpoint: "https://ingest.<region>.signoz.cloud:443/v1/logs",
    headers: [{ name: "signoz-ingestion-key", placeholder: "<ingestion key>" }],
    docs: "https://signoz.io/docs/ingestion/signoz-cloud/overview/",
  },
];

export function logPresetById(id: string): LogDestinationPreset | undefined {
  return LOG_DESTINATION_PRESETS.find((preset) => preset.id === id);
}

export type LogHeader = { name: string; value: string };

/**
 * A header in a request body. On update, `value` left out (or null) keeps
 * the stored value: header values are credentials, sent in once and never
 * read back.
 */
export type LogHeaderChange = { name: string; value: string | null };

export type LogDestinationInput = {
  name: string;
  provider: LogDestinationProvider;
  endpoint: string;
  headers: LogHeaderChange[];
  enabled: boolean;
};

export const MAX_LOG_HEADERS = 20;

// RFC 9110 token characters.
const HEADER_NAME = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,64}$/;
// Set by the exporter itself; letting a destination override them breaks it.
const RESERVED_HEADERS = new Set([
  "host",
  "content-length",
  "content-type",
  "content-encoding",
  "connection",
  "transfer-encoding",
]);

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** An http(s) URL without credentials or fragment, or null. Plain http is allowed: a Collector on the same network. */
export function logEndpoint(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || url.hash) return null;
    if (/[<>]/.test(decodeURI(url.href))) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * A destination from a request body, or why it is not valid. `partial`
 * accepts a body that changes only some fields (PATCH): missing ones come
 * back undefined.
 */
export function parseLogDestination(
  body: Record<string, unknown>,
): LogDestinationInput | { error: string };
export function parseLogDestination(
  body: Record<string, unknown>,
  partial: true,
): Partial<LogDestinationInput> | { error: string };
export function parseLogDestination(
  body: Record<string, unknown>,
  partial = false,
): Partial<LogDestinationInput> | { error: string } {
  const out: Partial<LogDestinationInput> = {};

  if (!partial || body.name !== undefined) {
    const name = str(body.name).slice(0, 48);
    if (!name) return { error: "Give the destination a name" };
    out.name = name;
  }

  if (!partial || body.provider !== undefined) {
    const provider = str(body.provider) || "otlp";
    if (!LOG_DESTINATION_PROVIDERS.includes(provider as LogDestinationProvider)) {
      return { error: "Unknown provider" };
    }
    out.provider = provider as LogDestinationProvider;
  }

  if (!partial || body.endpoint !== undefined) {
    const endpoint = logEndpoint(str(body.endpoint));
    if (!endpoint) {
      return { error: "The endpoint must be a full http(s) URL, with the <placeholders> filled in" };
    }
    out.endpoint = endpoint;
  }

  if (!partial || body.headers !== undefined) {
    const raw = body.headers ?? [];
    if (!Array.isArray(raw)) return { error: "Headers must be a list" };
    if (raw.length > MAX_LOG_HEADERS) return { error: `At most ${MAX_LOG_HEADERS} headers` };
    const headers: LogHeaderChange[] = [];
    const seen = new Set<string>();
    for (const item of raw) {
      const name = str((item as { name?: unknown })?.name);
      const rawValue = (item as { value?: unknown })?.value;
      if (!name && !str(rawValue)) continue; // an empty row left in the form
      if (!HEADER_NAME.test(name)) return { error: `"${name.slice(0, 64)}" is not a valid header name` };
      const lower = name.toLowerCase();
      if (RESERVED_HEADERS.has(lower)) return { error: `${name} is set by the exporter and can't be changed` };
      if (seen.has(lower)) return { error: `${name} is listed twice` };
      seen.add(lower);
      let value: string | null = null;
      if (rawValue !== undefined && rawValue !== null) {
        if (typeof rawValue !== "string") return { error: `The value of ${name} must be text` };
        value = rawValue.trim();
        if (/[\r\n\0]/.test(value)) return { error: `The value of ${name} can't contain line breaks` };
        if (value.length > 4096) return { error: `The value of ${name} is too long` };
        if (!value) return { error: `Fill in ${name}, or remove it` };
      } else if (!partial) {
        return { error: `Fill in ${name}, or remove it` };
      }
      headers.push({ name, value });
    }
    out.headers = headers;
  }

  if (!partial || body.enabled !== undefined) {
    if (body.enabled !== undefined && typeof body.enabled !== "boolean") {
      return { error: "enabled must be true or false" };
    }
    out.enabled = body.enabled !== false;
  }

  return out;
}

/**
 * What a stored value looks like when read back: the last four characters,
 * enough to tell two tokens apart, never enough to use one.
 */
export function maskHeaderValue(value: string): string {
  return value.length <= 8 ? "••••" : `••••${value.slice(-4)}`;
}

/**
 * One OTLP/HTTP JSON log record, sent when a destination is saved or tested.
 * The same encoding the exporter uses (@opentelemetry/exporter-logs-otlp-http
 * sends JSON), so a destination that takes this takes the real traffic.
 */
export function otlpTestPayload(serviceName: string, now = Date.now()) {
  return {
    resourceLogs: [
      {
        resource: {
          attributes: [{ key: "service.name", value: { stringValue: serviceName } }],
        },
        scopeLogs: [
          {
            scope: { name: "openinary" },
            logRecords: [
              {
                timeUnixNano: `${now}000000`,
                severityNumber: 9,
                severityText: "INFO",
                eventName: "openinary.destination_test",
                body: { stringValue: "Openinary connected this log destination" },
                attributes: [{ key: "openinary.test", value: { boolValue: true } }],
              },
            ],
          },
        ],
      },
    ],
  };
}
