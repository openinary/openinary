// Axiom: the delivery log's store. One dataset, one row per delivery
// (lib/delivery-log.ts's axiomRows), written from UsageMeter's alarm and
// read back by the daily reconciliation against Autumn (lib/reconcile.ts).
//
// Plain fetch against Axiom's HTTP API - native ingest rather than OTLP, so
// rows land as flat columns (user_id, cdn_requests...) that APL can filter
// without reaching into an attributes map.

import { AXIOM, isProduction } from "./config.js";
import type { AxiomDeliveryRow } from "./lib/delivery-log.js";

/**
 * Axiom names are [A-Za-z0-9_-]. Checked because the dataset is spliced into
 * a URL path and into APL, and a var is still input.
 */
export function isDatasetName(name: string): boolean {
  return /^[A-Za-z0-9_-]{1,128}$/.test(name);
}

/** Shipping is on: a deployed Worker with a dataset and an ingest token. */
export function axiomIngestEnabled(): boolean {
  return Boolean(
    isProduction && AXIOM?.ingestToken && isDatasetName(AXIOM.dataset),
  );
}

/** Reading is on: a dataset and a query token (any environment, so `wrangler dev` can read prod's preprod dataset if given one). */
export function axiomQueryEnabled(): boolean {
  return Boolean(AXIOM?.queryToken && isDatasetName(AXIOM.dataset));
}

/** The dataset's name, once axiomQueryEnabled() said yes. */
export function axiomDataset(): string {
  if (!AXIOM || !isDatasetName(AXIOM.dataset))
    throw new Error("AXIOM_DATASET is unset or not a valid dataset name");
  return AXIOM.dataset;
}

export type IngestOutcome =
  /** Accepted, or nothing to do. */
  | "ok"
  /** Worth sending again later: network failure, 429, 5xx, auth not set up yet. */
  | "retry"
  /** Axiom answered and refused rows for good (malformed). Not retried. */
  | "dropped";

/**
 * Sends rows to the dataset. Never throws: it runs inside UsageMeter's alarm,
 * after the storage writes it must not roll back.
 */
export async function ingestRows(
  rows: AxiomDeliveryRow[],
): Promise<IngestOutcome> {
  if (rows.length === 0 || !AXIOM || !axiomIngestEnabled()) return "ok";
  try {
    const response = await fetch(
      AXIOM.edgeUrl
        ? `${AXIOM.edgeUrl}/v1/ingest/${AXIOM.dataset}`
        : `${AXIOM.url}/v1/datasets/${AXIOM.dataset}/ingest`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${AXIOM.ingestToken}`,
        },
        body: JSON.stringify(rows),
      },
    );
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 200);
      console.error(
        `Axiom rejected ${rows.length} rows: ${response.status} ${detail}`,
      );
      // 401/403/404 are a token or dataset not set up yet - exactly the
      // window in which keeping the rows matters - so only a 400/413 (the
      // payload itself is wrong) is given up on.
      return response.status === 400 || response.status === 413
        ? "dropped"
        : "retry";
    }
    const result = (await response.json().catch(() => null)) as {
      failed?: number;
      failures?: { error?: string }[];
    } | null;
    if (result?.failed) {
      // Partial: the accepted rows are in. Resending the whole batch would
      // only duplicate them (harmless, ids dedupe) while the refused ones
      // would be refused again.
      console.error(
        "%s",
        `Axiom refused ${result.failed}/${rows.length} rows`,
        result.failures?.[0]?.error,
      );
    }
    return "ok";
  } catch (error) {
    console.error("Axiom ingest failed", error);
    return "retry";
  }
}

export type AplRow = Record<string, unknown>;

/**
 * Runs an APL query and returns its first table as objects. Throws: the only
 * callers are the cron and the admin panel, both of which report failures.
 */
export async function queryApl(
  apl: string,
  start: Date,
  end: Date,
): Promise<AplRow[]> {
  if (!AXIOM) throw new Error("Axiom is not configured (AXIOM_DATASET unset)");
  if (!AXIOM.queryToken) throw new Error("AXIOM_QUERY_TOKEN is not set");
  const response = await fetch(`${AXIOM.url}/v1/datasets/_apl?format=tabular`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${AXIOM.queryToken}`,
    },
    body: JSON.stringify({
      apl,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    }),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`Axiom query failed: ${response.status} ${detail}`);
  }
  return tabularRows(await response.json());
}

/**
 * Axiom's tabular format is column-major: `fields` names the columns,
 * `columns[i]` holds every value of field i. Turned back into rows here.
 */
export function tabularRows(body: unknown): AplRow[] {
  const table = (
    body as {
      tables?: { fields?: { name: string }[]; columns?: unknown[][] }[];
    }
  )?.tables?.[0];
  if (!table?.fields || !table.columns) return [];
  const names = table.fields.map((field) => field.name);
  const length = table.columns[0]?.length ?? 0;
  const rows: AplRow[] = [];
  for (let r = 0; r < length; r++) {
    const row: AplRow = {};
    names.forEach((name, c) => {
      row[name] = table.columns?.[c]?.[r];
    });
    rows.push(row);
  }
  return rows;
}

/** The dataset as an APL table reference. */
export function aplDataset(): string {
  if (!AXIOM || !isDatasetName(AXIOM.dataset)) {
    throw new Error("AXIOM_DATASET is unset or not a valid dataset name");
  }
  return `['${AXIOM.dataset}']`;
}
