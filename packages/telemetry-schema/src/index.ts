/**
 * Every telemetry event an instance may send, as the instance types it
 * (apps/api) and as the proxy checks it (apps/telemetry). Pure: the proxy is
 * a Worker, so nothing here may import Node.
 */

export const COUNT_BUCKETS = ["0", "1-10", "11-100", "101-1000", "1000+"] as const;
export type CountBucket = (typeof COUNT_BUCKETS)[number];

export function bucketCount(n: number): CountBucket {
  if (n <= 0) return "0";
  if (n <= 10) return "1-10";
  if (n <= 100) return "11-100";
  if (n <= 1000) return "101-1000";
  return "1000+";
}

/** Onboarding answers are option ids, never free text. */
export const SLUG = /^[a-z0-9-]{1,40}$/;
export const MAX_USE_CASES = 20;

type StorageBackend = "s3" | "local";

export type TelemetryEvent =
  | {
      event: "instance_started";
      properties: {
        version: string;
        deployment_mode: string;
        storage_backend: StorageBackend;
        os_platform: string;
        os_arch: string;
        node_version: string;
      };
    }
  | {
      event: "daily_heartbeat";
      properties: {
        version: string;
        deployment_mode: string;
        storage_backend: StorageBackend;
        video_jobs_bucket: CountBucket;
      };
    }
  | {
      event: "onboarding_completed";
      properties: {
        role: string;
        use_cases: string[];
        source: string;
      };
    };

const MAX_STRING_LEN = 64;

const shortString = (v: unknown) =>
  typeof v === "string" && v.length > 0 && v.length <= MAX_STRING_LEN;
const slug = (v: unknown) => typeof v === "string" && SLUG.test(v);
const backend = (v: unknown) => v === "s3" || v === "local";

type Properties = Record<string, unknown>;
type Check = (v: unknown) => boolean;

// The exact, closed set of properties per event: anything else is rejected.
// Typed from TelemetryEvent, so an event or property added to one and not
// the other fails to compile.
const SCHEMAS: {
  [E in TelemetryEvent as E["event"]]: { [K in keyof E["properties"]]-?: Check };
} = {
  instance_started: {
    version: shortString,
    deployment_mode: shortString,
    storage_backend: backend,
    os_platform: shortString,
    os_arch: shortString,
    node_version: shortString,
  },
  daily_heartbeat: {
    version: shortString,
    deployment_mode: shortString,
    storage_backend: backend,
    video_jobs_bucket: (v) => (COUNT_BUCKETS as readonly unknown[]).includes(v),
  },
  onboarding_completed: {
    role: slug,
    use_cases: (v) =>
      Array.isArray(v) && v.length <= MAX_USE_CASES && v.every(slug),
    source: slug,
  },
};

export function isTelemetryEvent(event: unknown, properties: Properties): boolean {
  if (typeof event !== "string" || !Object.prototype.hasOwnProperty.call(SCHEMAS, event)) return false;
  const schema: Record<string, Check> = SCHEMAS[event as TelemetryEvent["event"]];
  const keys = Object.keys(properties);
  return (
    keys.length === Object.keys(schema).length &&
    Object.entries(schema).every(
      ([key, valid]) => key in properties && valid(properties[key]),
    )
  );
}

/** An instance id: a UUID, derived from the instance's secret or random. */
const INSTANCE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The body an instance POSTs: one event with who sent it and when. */
export type TelemetryPayload = TelemetryEvent & {
  instance_id: string;
  /** ISO 8601 */
  timestamp: string;
};

export function telemetryPayload(
  instanceId: string,
  event: TelemetryEvent,
  now = new Date(),
): TelemetryPayload {
  return { instance_id: instanceId, ...event, timestamp: now.toISOString() };
}

export function isTelemetryPayload(body: unknown): body is TelemetryPayload {
  if (typeof body !== "object" || body === null) return false;
  const b = body as Record<string, unknown>;
  if (typeof b.instance_id !== "string" || !INSTANCE_ID.test(b.instance_id)) return false;
  if (typeof b.timestamp !== "string" || Number.isNaN(Date.parse(b.timestamp))) return false;
  if (typeof b.properties !== "object" || b.properties === null) return false;
  return isTelemetryEvent(b.event, b.properties as Properties);
}
