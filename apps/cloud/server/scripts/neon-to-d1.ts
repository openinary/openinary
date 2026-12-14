// One-off: copies the Cloud database from Neon Postgres into D1.
//
//   DATABASE_URL=<neon url> tsx scripts/neon-to-d1.ts > /tmp/copy.sql
//   wrangler d1 execute openinary-cloud --remote --file /tmp/copy.sql
//
// Reads Neon only (SELECTs), never writes it. Every row is an upsert
// (ON CONFLICT DO UPDATE), so running it again after the switch catches the
// rows written in between without duplicating anything, and without the
// delete-then-insert of INSERT OR REPLACE, which would cascade to child rows.
// Expected row counts go to stderr, to compare with D1 after the import.
//
// Each column is converted by its type in the D1 schema (shared/db/schema),
// not by guessing from the value. Rows come out of Postgres as row_to_json,
// so timestamps arrive as ISO text with no zone (the columns are
// `timestamp without time zone`, written in UTC) and are read back as UTC,
// never in this machine's local time.

import { type SQLiteColumn, SQLiteTable, getTableConfig } from "drizzle-orm/sqlite-core";
import * as auth from "../shared/db/schema/auth.js";
import * as bucket from "../shared/db/schema/bucket.js";
import * as mcp from "../shared/db/schema/mcp.js";
import * as mediaDuration from "../shared/db/schema/media-duration.js";
import * as videoJob from "../shared/db/schema/video-job.js";
import * as workspaceEvent from "../shared/db/schema/workspace-event.js";
import { TABLE_ORDER } from "../shared/db/tables.js";

export { TABLE_ORDER };

export function schemaTables(): Map<string, SQLiteColumn[]> {
  const tables = new Map<string, SQLiteColumn[]>();
  for (const module of [auth, bucket, mcp, mediaDuration, videoJob, workspaceEvent]) {
    for (const value of Object.values(module)) {
      if (value instanceof SQLiteTable) {
        const config = getTableConfig(value);
        tables.set(config.name, config.columns);
      }
    }
  }
  return tables;
}

/** A Postgres `timestamp without time zone`, as row_to_json writes it, in ms. */
function utcMs(value: string): number {
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new Error(`Unreadable timestamp: ${value}`);
  return ms;
}

/** One value as a SQLite literal, converted for the column it lands in. */
export function sqlValue(column: Pick<SQLiteColumn, "columnType" | "name">, value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  switch (column.columnType) {
    case "SQLiteTimestamp":
      return String(typeof value === "number" ? value : utcMs(String(value)));
    case "SQLiteBoolean":
      return value ? "1" : "0";
    case "SQLiteInteger":
    case "SQLiteReal": {
      const n = Number(value);
      if (!Number.isFinite(n)) throw new Error(`${column.name}: not a number: ${value}`);
      return String(n);
    }
    default: {
      // Text. A Postgres text[] or jsonb arrives as a JSON value: stored as
      // its JSON text, which is what better-auth (string[] and json fields on
      // SQLite) and drizzle's mode: "json" both read back.
      const text = typeof value === "string" ? value : JSON.stringify(value);
      return `'${text.replaceAll("'", "''")}'`;
    }
  }
}

/** The upsert for one source row; columns D1 doesn't have are reported, not copied. */
export function upsertFor(
  table: string,
  columns: SQLiteColumn[],
  row: Record<string, unknown>,
  dropped: Set<string>,
): string {
  const known = new Set(columns.map((c) => c.name));
  for (const key of Object.keys(row)) if (!known.has(key)) dropped.add(`${table}.${key}`);
  const present = columns.filter((c) => c.name in row);
  const primary = columns.filter((c) => c.primary).map((c) => c.name);
  if (primary.length === 0) throw new Error(`${table} has no primary key`);
  const names = present.map((c) => `"${c.name}"`).join(", ");
  const values = present.map((c) => sqlValue(c, row[c.name])).join(", ");
  const updates = present
    .filter((c) => !primary.includes(c.name))
    .map((c) => `"${c.name}" = excluded."${c.name}"`)
    .join(", ");
  const onConflict = updates
    ? `ON CONFLICT (${primary.map((p) => `"${p}"`).join(", ")}) DO UPDATE SET ${updates}`
    : "ON CONFLICT DO NOTHING";
  return `INSERT INTO "${table}" (${names}) VALUES (${values}) ${onConflict};`;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL (the Neon database to copy from)");
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  const tables = schemaTables();
  const missing = [...tables.keys()].filter((t) => !TABLE_ORDER.includes(t));
  if (missing.length) throw new Error(`Not in TABLE_ORDER: ${missing.join(", ")}`);

  const dropped = new Set<string>();
  const counts: Record<string, number> = {};
  for (const table of TABLE_ORDER) {
    const columns = tables.get(table);
    if (!columns) throw new Error(`Not in the D1 schema: ${table}`);
    const rows = (await sql.query(`SELECT row_to_json(src) AS r FROM "${table}" src`)) as { r: Record<string, unknown> }[];
    counts[table] = rows.length;
    for (const { r } of rows) process.stdout.write(`${upsertFor(table, columns, r, dropped)}\n`);
  }
  if (dropped.size) console.error(`Source columns with no D1 column (not copied): ${[...dropped].join(", ")}`);
  console.error(JSON.stringify(counts, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
