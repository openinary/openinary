import { type SQL, type SQLWrapper, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";

// The Cloud database is D1, reached through the Worker's DB binding. A binding
// only exists inside a request, cron or Durable Object, so worker/index.ts
// calls bindDb(env.DB) at the top of fetch and scheduled. `db` itself never
// changes: it sits on a stand-in that forwards to the latest binding, so the
// ~25 modules that query, and better-auth's adapter (which keeps the instance
// it was built with), never see the binding. Not read from
// "cloudflare:workers": these modules also run under plain tsx in tests,
// where that specifier doesn't exist (same reason as worker/lib/auth.ts's
// bindSessionKv).
//
// The media container has no binding: its queries go through the Worker
// (worker/container-db.ts).

// drizzle's own name for the binding: D1Database is a Workers type, and this
// file is also compiled for the container and the tests, which lack it.
type D1 = Parameters<typeof drizzle>[0];

let bound: D1 | undefined;

function current(): D1 {
  if (!bound) throw new Error("D1 is not bound: call bindDb(env.DB) before querying");
  return bound;
}

// drizzle only calls prepare() and batch() on the binding.
const forwarding = {
  prepare: (query: string) => current().prepare(query),
  batch: (statements: Parameters<D1["batch"]>[0]) => current().batch(statements),
} as unknown as D1;

export const db = drizzle(forwarding);

export function bindDb(d1: D1 | undefined): void {
  if (d1) bound = d1;
}

/**
 * `column` starts with `prefix`, compared exactly. Not LIKE: SQLite's LIKE
 * ignores ASCII case and treats `_` and `%` in the prefix as wildcards, and
 * these prefixes are tenant roots ("ugc/{userId}/{bucketId}"), where a loose
 * match would reach another account's rows.
 */
export function startsWith(column: SQLWrapper, prefix: string): SQL {
  return sql`substr(${column}, 1, ${prefix.length}) = ${prefix}`;
}

/** D1 refuses a statement with more than 100 bound parameters. */
export const D1_MAX_PARAMS = 100;

export function chunks<T>(items: readonly T[], size = D1_MAX_PARAMS - 10): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
