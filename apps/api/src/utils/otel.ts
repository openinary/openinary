// Opt-in OpenTelemetry export of deliveries: counters and a duration histogram
// for dashboards, and one log record per request for anyone who wants the
// URL and transformation behind those numbers.
//
// Off unless an OTLP endpoint is configured, either with the standard OTEL_*
// variables (metrics and logs) or as log destinations connected from the
// dashboard (logs only, config/log-destinations.ts), and the SDK is only
// loaded then, so a default install pays nothing for it. It speaks plain
// OTLP/HTTP, so where the data goes (a Collector, Grafana, Axiom, Datadog,
// ClickHouse, ...) is decided outside this codebase.
//
// Every log record goes to every destination at once: one LoggerProvider,
// one FanOutProcessor holding a batch processor per destination, which the
// dashboard can add to and take from while the server runs.
//
// What it sends and how to point it somewhere: docs/configuration/opentelemetry.

import type { Counter, Histogram } from "@opentelemetry/api";
import type { Context } from "@opentelemetry/api";
import type { Logger } from "@opentelemetry/api-logs";
import type { LoggerProvider, LogRecordExporter, LogRecordProcessor, SdkLogRecord } from "@opentelemetry/sdk-logs";
import type { PushMetricExporter } from "@opentelemetry/sdk-metrics";
import { logger, serializeError, type TransformOutcome } from "@openinary/core";
import { splitTransformPath } from "@openinary/core/url";
import { readVersion } from "shared";
import { type DeliveryKind, deliveryKind } from "./activity-log";

export type DeliveryRoute = "t" | "authenticated";

export type Delivery = {
  route: DeliveryRoute;
  /** Decoded path below the route's mount, signature segment included. */
  path: string;
  method: string;
  status: number;
  /** How the transform route served it; undefined on errors and 429s. */
  outcome?: TransformOutcome;
  durationMs: number;
  /** The dashboard showing an asset to its owner rather than the public. */
  dashboard: boolean;
};

// A real nested path with a transformation in front of it fits; a pathological
// one does not get to make every log row huge.
const PATH_MAX = 512;

type Instruments = {
  requests: Counter;
  transforms: Counter;
  duration: Histogram;
  shutdown: () => Promise<void>;
  flush: () => Promise<void>;
};

/** Metrics: only with the OTEL_* variables. */
let instruments: Instruments | null = null;

/**
 * Sends each record to every processor it holds, keyed by destination id
 * ("env" for the OTEL_* one). The SDK's own multi-processor is fixed at
 * construction; this one is what lets a destination come and go at runtime.
 */
export class FanOutProcessor implements LogRecordProcessor {
  readonly #processors = new Map<string, { processor: LogRecordProcessor; signature: string }>();

  get size(): number {
    return this.#processors.size;
  }

  ids(): string[] {
    return [...this.#processors.keys()];
  }

  signature(id: string): string | undefined {
    return this.#processors.get(id)?.signature;
  }

  set(id: string, processor: LogRecordProcessor, signature = ""): void {
    const previous = this.#processors.get(id);
    this.#processors.set(id, { processor, signature });
    // Flushes what the replaced one still buffered: nothing is dropped on an edit.
    if (previous) void previous.processor.shutdown().catch(() => {});
  }

  async remove(id: string): Promise<void> {
    const previous = this.#processors.get(id);
    if (!previous) return;
    this.#processors.delete(id);
    await previous.processor.shutdown().catch(() => {});
  }

  onEmit(record: SdkLogRecord, context?: Context): void {
    for (const { processor } of this.#processors.values()) processor.onEmit(record, context);
  }

  async forceFlush(): Promise<void> {
    await Promise.all([...this.#processors.values()].map(({ processor }) => processor.forceFlush()));
  }

  async shutdown(): Promise<void> {
    const all = [...this.#processors.values()];
    this.#processors.clear();
    await Promise.all(all.map(({ processor }) => processor.shutdown()));
  }
}

type LogPipeline = { provider: LoggerProvider; logger: Logger; fanout: FanOutProcessor };

/** Logs: created by the first destination, env or dashboard. */
let logs: LogPipeline | null = null;
let logsStarting: Promise<LogPipeline> | null = null;

async function buildResource() {
  const resources = await import("@opentelemetry/resources");
  // OTEL_SERVICE_NAME and OTEL_RESOURCE_ATTRIBUTES override these defaults.
  return resources
    .defaultResource()
    .merge(
      resources.resourceFromAttributes({
        "service.name": "openinary",
        "service.version": readVersion(),
      }),
    )
    .merge(resources.detectResources({ detectors: [resources.envDetector] }));
}

function ensureLogs(): Promise<LogPipeline> {
  if (logs) return Promise.resolve(logs);
  logsStarting ??= (async () => {
    const [logsSdk, resource] = await Promise.all([import("@opentelemetry/sdk-logs"), buildResource()]);
    const fanout = new FanOutProcessor();
    const provider = new logsSdk.LoggerProvider({ resource, processors: [fanout] });
    logs = { provider, logger: provider.getLogger("openinary"), fanout };
    logsStarting = null;
    return logs;
  })();
  return logsStarting;
}

/**
 * Whether an OTLP destination is configured. Same variables the SDK reads, so
 * nothing here is Openinary-specific; OTEL_SDK_DISABLED wins over all of them.
 */
export function otelConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.OTEL_SDK_DISABLED?.toLowerCase() === "true") return false;
  return !!(
    env.OTEL_EXPORTER_OTLP_ENDPOINT ||
    env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT ||
    env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT
  );
}

export type OtelOptions = {
  /** Tests pass in-memory exporters; production uses OTLP/HTTP. */
  metricExporter?: PushMetricExporter;
  logExporter?: LogRecordExporter;
  /** Default 60s, or OTEL_METRIC_EXPORT_INTERVAL. */
  exportIntervalMillis?: number;
  env?: NodeJS.ProcessEnv;
};

/**
 * Starts the export when configured (or when exporters are passed in).
 * Never throws: a broken telemetry setup must not stop the server.
 */
export async function initOtel(options: OtelOptions = {}): Promise<boolean> {
  const env = options.env ?? process.env;
  const injected = !!(options.metricExporter || options.logExporter);
  if (instruments || (!injected && !otelConfigured(env))) return !!instruments;

  try {
    const [metricsSdk, logsSdk, resource] = await Promise.all([
      import("@opentelemetry/sdk-metrics"),
      import("@opentelemetry/sdk-logs"),
      buildResource(),
    ]);

    const metricExporter =
      options.metricExporter ??
      new (await import("@opentelemetry/exporter-metrics-otlp-http")).OTLPMetricExporter();
    const interval =
      options.exportIntervalMillis ?? (Number(env.OTEL_METRIC_EXPORT_INTERVAL) || 60_000);
    const meterProvider = new metricsSdk.MeterProvider({
      resource,
      readers: [
        new metricsSdk.PeriodicExportingMetricReader({
          exporter: metricExporter,
          exportIntervalMillis: interval,
          exportTimeoutMillis: Math.min(30_000, interval),
        }),
      ],
    });

    // Turns off the OTEL_* destination's logs only: a destination connected
    // from the dashboard is its own opt-in.
    const logsEnabled = env.OPENINARY_OTEL_DELIVERY_LOGS?.toLowerCase() !== "false";
    if (logsEnabled) {
      const logExporter =
        options.logExporter ??
        new (await import("@opentelemetry/exporter-logs-otlp-http")).OTLPLogExporter();
      (await ensureLogs()).fanout.set(
        ENV_DESTINATION,
        options.logExporter
          ? new logsSdk.SimpleLogRecordProcessor({ exporter: logExporter })
          : new logsSdk.BatchLogRecordProcessor({ exporter: logExporter }),
      );
    }

    const meter = meterProvider.getMeter("openinary");
    instruments = {
      requests: meter.createCounter("openinary.delivery.requests", {
        description: "Requests to the public delivery routes (/t and /authenticated)",
      }),
      transforms: meter.createCounter("openinary.transforms", {
        description:
          "Derivatives rendered: images and video thumbnails during a request, video transcodes when their job completes",
      }),
      duration: meter.createHistogram("openinary.delivery.duration", {
        description: "Time to answer a delivery request",
        unit: "ms",
      }),
      flush: () => meterProvider.forceFlush(),
      shutdown: () => meterProvider.shutdown(),
    };

    logger.info(
      { deliveryLogs: logsEnabled, exportIntervalMs: interval },
      "OpenTelemetry export enabled",
    );
    return true;
  } catch (error) {
    logger.error({ error: serializeError(error) }, "OpenTelemetry export failed to start");
    return false;
  }
}

/** The fan-out key of the OTEL_* destination; dashboard ones use their row id. */
export const ENV_DESTINATION = "env";

/** A dashboard destination, decrypted (config/log-destinations.ts). */
export type ExportDestination = { id: string; endpoint: string; headers: Record<string, string> };

let syncing: Promise<void> = Promise.resolve();

/**
 * Makes the dashboard destinations exactly `destinations`: new ones start,
 * removed or disabled ones flush and stop, edited ones are replaced. Leaves
 * the OTEL_* destination alone. Serialized, so two saves can't interleave.
 * `exporterFor` is for tests; production exports over OTLP/HTTP.
 */
export function syncLogDestinations(
  destinations: ExportDestination[],
  exporterFor?: (destination: ExportDestination) => LogRecordExporter,
): Promise<void> {
  const run = syncing.then(async () => {
    if (destinations.length === 0 && !logs) return;
    const [{ fanout }, logsSdk] = await Promise.all([ensureLogs(), import("@opentelemetry/sdk-logs")]);
    const wanted = new Map(destinations.map((d) => [d.id, d]));
    for (const id of fanout.ids()) {
      if (id !== ENV_DESTINATION && !wanted.has(id)) await fanout.remove(id);
    }
    for (const destination of destinations) {
      const signature = JSON.stringify([destination.endpoint, destination.headers]);
      if (fanout.signature(destination.id) === signature) continue;
      const exporter =
        exporterFor?.(destination) ??
        new (await import("@opentelemetry/exporter-logs-otlp-http")).OTLPLogExporter({
          url: destination.endpoint,
          headers: destination.headers,
        });
      fanout.set(
        destination.id,
        exporterFor
          ? new logsSdk.SimpleLogRecordProcessor({ exporter })
          : new logsSdk.BatchLogRecordProcessor({ exporter }),
        signature,
      );
    }
  });
  // A failed sync must not wedge every later one.
  syncing = run.catch((error) => {
    logger.error({ error: serializeError(error) }, "Could not update the log destinations");
  });
  return run;
}

/** The ids of the destinations currently receiving records. For tests and the dashboard. */
export function activeLogDestinations(): string[] {
  return logs?.fanout.ids() ?? [];
}

/** The request path's parts, with an /authenticated signature dropped. */
export function deliveryParts(route: DeliveryRoute, path: string) {
  let rest = path.replace(/^\/+/, "");
  if (route === "authenticated" && rest.startsWith("s--")) {
    rest = rest.slice(rest.indexOf("/") + 1 || rest.length);
  }
  const { transform, filePath } = splitTransformPath(rest);
  return {
    path: rest.slice(0, PATH_MAX),
    transform: transform.slice(0, PATH_MAX),
    filePath: filePath.slice(0, PATH_MAX),
    kind: deliveryKind(filePath),
  };
}

/** Records one delivery. A no-op until initOtel has succeeded. */
export function recordDelivery(delivery: Delivery): void {
  const log = logs && logs.fanout.size > 0 ? logs.logger : null;
  if (!instruments && !log) return;
  const parts = deliveryParts(delivery.route, delivery.path);

  // Low-cardinality only: every distinct value here is a new time series.
  const attributes = {
    "openinary.route": delivery.route,
    "openinary.kind": parts.kind,
    "openinary.outcome": delivery.outcome ?? "none",
    "openinary.dashboard": delivery.dashboard,
    "http.request.method": delivery.method,
    "http.response.status_code": delivery.status,
  };
  if (instruments) {
    instruments.requests.add(1, attributes);
    instruments.duration.record(delivery.durationMs, attributes);
    if (delivery.outcome === "transformed") {
      instruments.transforms.add(1, { "openinary.kind": parts.kind, "openinary.trigger": "request" });
    }
  }

  log?.emit({
    eventName: "openinary.delivery",
    severityText: "INFO",
    body: `${delivery.method} /${delivery.route}/${parts.path} ${delivery.status}`,
    attributes: {
      ...attributes,
      "url.path": `/${delivery.route}/${parts.path}`,
      "openinary.file": parts.filePath,
      "openinary.transform": parts.transform,
      "openinary.duration_ms": delivery.durationMs,
    },
  });
}

/** Counts a video transcode the job queue finished. */
export function recordVideoTranscode(job: { file_path: string }): void {
  if (!instruments) return;
  const kind: DeliveryKind = deliveryKind(job.file_path);
  instruments.transforms.add(1, { "openinary.kind": kind, "openinary.trigger": "video_job" });
}

/** Exports whatever is buffered now. For tests and shutdown. */
export async function flushOtel(): Promise<void> {
  await Promise.all([instruments?.flush(), logs?.provider.forceFlush()]);
}

/** Flushes and stops, giving up after `timeoutMs` so shutdown never hangs. */
export async function shutdownOtel(timeoutMs = 3_000): Promise<void> {
  const current = instruments;
  const pipeline = logs;
  instruments = null;
  logs = null;
  if (!current && !pipeline) return;
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    Promise.all([current?.shutdown(), pipeline?.provider.shutdown()]).catch((error) => {
      logger.warn({ error: serializeError(error) }, "OpenTelemetry shutdown failed");
    }),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, timeoutMs);
    }),
  ]);
  clearTimeout(timer);
}
