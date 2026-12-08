// Log destinations connected from the dashboard: OTLP/HTTP endpoints that get
// one log record per delivery, alongside (or instead of) the one the OTEL_*
// variables configure. The convention is OTLP, like S3 for buckets, so any
// backend that takes OpenTelemetry logs works without code - the presets in
// @openinary/core/log-destination only pre-fill the form.
//
// Stored in log_destination, on SQLite or Postgres like every table. Header
// values are the credentials (Authorization: Bearer ..., api-key: ...), so
// the whole header list is sealed with the bucket secrets' key
// (bucket-secrets.ts), bound to the row id, and never read back out.
//
// Off by default: nothing is sent, and the OpenTelemetry SDK is not even
// loaded, until a destination exists and is enabled.

import { randomUUID } from "node:crypto";
import { getDatabase, type LogDestinationTable, type Selectable } from "shared";
import { logger, serializeError } from "@openinary/core";
import {
  type LogDestinationInput,
  type LogDestinationProvider,
  type LogHeader,
  type LogHeaderChange,
  maskHeaderValue,
  otlpTestPayload,
} from "@openinary/core/log-destination";
import { otelConfigured, syncLogDestinations, type ExportDestination } from "../utils/otel";
import { decryptSecret, encryptSecret } from "./bucket-secrets";

type Row = Selectable<LogDestinationTable>;

/** What the API shows of a destination. Header values only as a hint. */
export type LogDestinationView = {
  id: string;
  name: string;
  source: "env" | "dashboard";
  provider: LogDestinationProvider | "env";
  endpoint: string;
  headers: { name: string; hint: string }[];
  enabled: boolean;
  createdAt: string | null;
};

/** A save the user can fix: shown as is in the form. */
export class LogDestinationError extends Error {}

// Additional data for the seal, so a sealed value can't be moved between a
// bucket and a destination (they share the key derivation).
const aad = (id: string) => `log-destination:${id}`;

function seal(headers: LogHeader[], id: string): string {
  return encryptSecret(JSON.stringify(headers), aad(id));
}

function unseal(row: Row): LogHeader[] {
  return JSON.parse(decryptSecret(row.headers_enc, aad(row.id))) as LogHeader[];
}

function view(row: Row, headers: LogHeader[]): LogDestinationView {
  return {
    id: row.id,
    name: row.name,
    source: "dashboard",
    provider: row.provider as LogDestinationProvider,
    endpoint: row.endpoint,
    headers: headers.map((h) => ({ name: h.name, hint: maskHeaderValue(h.value) })),
    enabled: row.enabled === 1,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/** The header names of an OTEL_EXPORTER_OTLP_*HEADERS value ("a=1,b=2"). */
function envHeaderNames(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((pair) => decodeURIComponent(pair.split("=")[0]?.trim() ?? ""))
    .filter(Boolean);
}

/** The OTEL_* destination, read-only in the dashboard, when it exports logs. */
function envView(env: NodeJS.ProcessEnv = process.env): LogDestinationView | null {
  if (!otelConfigured(env) || env.OPENINARY_OTEL_DELIVERY_LOGS?.toLowerCase() === "false") return null;
  const base = env.OTEL_EXPORTER_OTLP_ENDPOINT?.replace(/\/+$/, "");
  const endpoint = env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT || (base ? `${base}/v1/logs` : "");
  if (!endpoint) return null;
  const names = envHeaderNames(env.OTEL_EXPORTER_OTLP_LOGS_HEADERS || env.OTEL_EXPORTER_OTLP_HEADERS);
  return {
    id: "env",
    name: "Environment",
    source: "env",
    provider: "env",
    endpoint,
    headers: names.map((name) => ({ name, hint: "••••" })),
    enabled: true,
    createdAt: null,
  };
}

async function rows(): Promise<Row[]> {
  return (await getDatabase()).selectFrom("log_destination").selectAll().orderBy("created_at", "asc").execute();
}

async function rowById(id: string): Promise<Row | undefined> {
  return (await getDatabase()).selectFrom("log_destination").selectAll().where("id", "=", id).executeTakeFirst();
}

/** Readable headers, or [] (with a warning) for a row sealed under another BETTER_AUTH_SECRET. */
function headersOf(row: Row): LogHeader[] | null {
  try {
    return unseal(row);
  } catch (error) {
    logger.warn(
      { destination: row.id, error: serializeError(error) },
      "A log destination's headers can't be decrypted (was BETTER_AUTH_SECRET changed?)",
    );
    return null;
  }
}

/** The OTEL_* destination first, then every dashboard one, oldest first. */
export async function listLogDestinations(): Promise<LogDestinationView[]> {
  const list = (await rows()).map((row) => view(row, headersOf(row) ?? []));
  const env = envView();
  return env ? [env, ...list] : list;
}

const TEST_TIMEOUT_MS = 10_000;

/**
 * Sends one test record, the way the exporter will. A destination that
 * refuses it would refuse every delivery, so the save fails instead, with
 * the provider's own answer ("401 invalid token", "404 dataset not found").
 */
export async function testLogDestination(endpoint: string, headers: LogHeader[]): Promise<void> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        ...Object.fromEntries(headers.map((h) => [h.name, h.value])),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(otlpTestPayload(process.env.OTEL_SERVICE_NAME || "openinary")),
      signal: AbortSignal.timeout(TEST_TIMEOUT_MS),
      redirect: "manual",
    });
  } catch (error) {
    const e = error as { name?: string; message?: string; cause?: { code?: string; message?: string } };
    const reason =
      e?.name === "TimeoutError"
        ? `no answer within ${TEST_TIMEOUT_MS / 1000}s`
        : e?.cause?.code || e?.cause?.message || e?.message || "unreachable";
    throw new LogDestinationError(`Could not reach this endpoint (${reason})`);
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 200);
    throw new LogDestinationError(
      `The endpoint refused a test log: ${response.status}${detail ? ` ${detail}` : ""}`,
    );
  }
}

const complete = (headers: LogHeaderChange[]): LogHeader[] =>
  headers.map((h) => {
    if (h.value === null) throw new LogDestinationError(`Fill in ${h.name}, or remove it`);
    return { name: h.name, value: h.value };
  });

/** Saves a destination once it has taken a test record (unless saved disabled). */
export async function createLogDestination(input: LogDestinationInput): Promise<LogDestinationView> {
  const headers = complete(input.headers);
  if (input.enabled) await testLogDestination(input.endpoint, headers);
  const id = randomUUID();
  const row: Row = {
    id,
    name: input.name,
    provider: input.provider,
    endpoint: input.endpoint,
    headers_enc: seal(headers, id),
    enabled: input.enabled ? 1 : 0,
    created_at: Date.now(),
  };
  await (await getDatabase()).insertInto("log_destination").values(row).execute();
  await refreshLogExport();
  return view(row, headers);
}

/**
 * Changes some fields. A header sent without a value keeps the stored one,
 * matched by name; one left out of the list is removed. Whatever changes the
 * connection (endpoint, headers, turning it on) is tested again first.
 */
export async function updateLogDestination(
  id: string,
  change: Partial<LogDestinationInput>,
): Promise<LogDestinationView | null> {
  const existing = await rowById(id);
  if (!existing) return null;
  const stored = headersOf(existing);

  let headers = stored ?? [];
  if (change.headers) {
    const byName = new Map((stored ?? []).map((h) => [h.name.toLowerCase(), h.value]));
    headers = change.headers.map((h) => {
      const value = h.value ?? byName.get(h.name.toLowerCase());
      if (value === undefined) throw new LogDestinationError(`Fill in ${h.name}, or remove it`);
      return { name: h.name, value };
    });
  } else if (!stored) {
    throw new LogDestinationError("This destination's headers can't be read any more: enter them again");
  }

  const endpoint = change.endpoint ?? existing.endpoint;
  const enabled = change.enabled ?? existing.enabled === 1;
  const reconnects =
    endpoint !== existing.endpoint || change.headers !== undefined || (enabled && existing.enabled !== 1);
  if (enabled && reconnects) await testLogDestination(endpoint, headers);

  const row: Row = {
    ...existing,
    name: change.name ?? existing.name,
    provider: change.provider ?? existing.provider,
    endpoint,
    headers_enc: change.headers ? seal(headers, id) : existing.headers_enc,
    enabled: enabled ? 1 : 0,
  };
  const { id: _id, created_at: _created, ...fields } = row;
  await (await getDatabase()).updateTable("log_destination").set(fields).where("id", "=", id).execute();
  await refreshLogExport();
  return view(row, headers);
}

export async function deleteLogDestination(id: string): Promise<boolean> {
  const { numDeletedRows } = await (await getDatabase())
    .deleteFrom("log_destination")
    .where("id", "=", id)
    .executeTakeFirst();
  if (Number(numDeletedRows) === 0) return false;
  await refreshLogExport();
  return true;
}

/** Re-tests a saved destination with its stored headers. */
export async function retestLogDestination(id: string): Promise<boolean> {
  const row = await rowById(id);
  if (!row) return false;
  const headers = headersOf(row);
  if (!headers) throw new LogDestinationError("This destination's headers can't be read any more: enter them again");
  await testLogDestination(row.endpoint, headers);
  return true;
}

/** Every enabled dashboard destination, decrypted, for the exporter. */
export async function enabledLogDestinations(): Promise<ExportDestination[]> {
  const out: ExportDestination[] = [];
  for (const row of await rows()) {
    if (row.enabled !== 1) continue;
    const headers = headersOf(row);
    if (!headers) continue;
    out.push({
      id: row.id,
      endpoint: row.endpoint,
      headers: Object.fromEntries(headers.map((h) => [h.name, h.value])),
    });
  }
  return out;
}

/** Points the exporter at what the table holds now. Never throws. */
export async function refreshLogExport(): Promise<void> {
  try {
    await syncLogDestinations(await enabledLogDestinations());
  } catch (error) {
    logger.error({ error: serializeError(error) }, "Could not load the log destinations");
  }
}

// Another node behind the same database picks up a change within this long;
// the node that saved it applies it at once.
const RESYNC_MS = 60_000;
let resync: NodeJS.Timeout | undefined;

/** At startup, after initOtel: starts the dashboard destinations and keeps them in sync. */
export async function startLogExport(): Promise<void> {
  await refreshLogExport();
  resync ??= setInterval(() => void refreshLogExport(), RESYNC_MS);
  resync.unref();
}

export function stopLogExport(): void {
  clearInterval(resync);
  resync = undefined;
}
