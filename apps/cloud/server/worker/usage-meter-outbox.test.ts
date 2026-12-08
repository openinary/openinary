// UsageMeter's Axiom shipping: a window Axiom does not take is kept in the
// outbox and resent, with the same event ids, once Axiom answers again. The
// daily reconciliation against Autumn assumes exactly that, so a regression
// here shows up as a false "billed, not logged" alert.

import assert from "node:assert/strict";
import { register } from "node:module";

const stub =
  "export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }";
register(
  "data:text/javascript," +
    encodeURIComponent(
      `export async function resolve(s, c, next) { return s === "cloudflare:workers" ? { url: "data:text/javascript," + ${JSON.stringify(encodeURIComponent(stub))}, shortCircuit: true } : next(s, c); }`,
    ),
);
process.env.DATABASE_URL ??= "postgresql://u:p@localhost/db";
// A deployed Worker with Axiom configured (config.ts reads these at import).
process.env.BETTER_AUTH_URL = "https://cdn.openinary.dev";
process.env.AXIOM_DATASET = "test-deliveries";
process.env.AXIOM_INGEST_TOKEN = "xaat-test";
// The EU edge deployment Openinary is on: ingest goes to the edge domain.
process.env.AXIOM_EDGE_URL = "https://eu-central-1.aws.edge.axiom.co/";

const { autumn } = await import("../shared/autumn.js");
const { UsageMeter } = await import("./usage-meter.js");
const { deliveryEvent } = await import("./lib/delivery-log.js");

autumn.customers.getOrCreate = (async () => {
  throw new Error("offline");
}) as never;
autumn.track = (async () => ({})) as never;

// Axiom stand-in: records what it was sent, or fails while `axiomDown`.
let axiomDown = false;
const ingested: { event_id: string; quiet: boolean; cdn_requests: number }[][] =
  [];
globalThis.fetch = (async (url: string, init: RequestInit) => {
  assert.equal(url, "https://eu-central-1.aws.edge.axiom.co/v1/ingest/test-deliveries");
  if (axiomDown) return new Response("unavailable", { status: 503 });
  const rows = JSON.parse(String(init.body));
  ingested.push(rows);
  return Response.json({ ingested: rows.length, failed: 0 });
}) as never;

const storage = new Map<string, unknown>();
const del = (keys: string | string[]) => {
  for (const key of Array.isArray(keys) ? keys : [keys]) storage.delete(key);
};
async function meter() {
  let ready: Promise<unknown> = Promise.resolve();
  const ctx = {
    id: { name: "user_1" },
    storage: {
      get: async (key: string) => storage.get(key),
      put: async (key: string | Record<string, unknown>, value?: unknown) => {
        if (typeof key === "string") storage.set(key, value);
        else for (const [k, v] of Object.entries(key)) storage.set(k, v);
      },
      delete: async (keys: string | string[]) => del(keys),
      list: async ({ prefix }: { prefix: string }) =>
        new Map(
          [...storage]
            .filter(([k]) => k.startsWith(prefix))
            .sort(([a], [b]) => a.localeCompare(b)),
        ),
      getAlarm: async () => null,
      setAlarm: async () => {},
    },
    blockConcurrencyWhile: (fn: () => Promise<unknown>) => (ready = fn()),
  };
  const kv = {
    get: async () => null,
    put: async () => {},
    delete: async () => {},
  };
  const instance = new UsageMeter(ctx as never, { BUCKET_OWNERS: kv } as never);
  await ready;
  return instance;
}

const event = (path: string, quiet = false) =>
  deliveryEvent({
    now: Date.now(),
    bucketId: "bkt",
    path,
    kind: "image",
    cache: "HIT",
    status: 200,
    quiet,
  });

// Axiom down: the window goes to the outbox, nothing is lost.
axiomDown = true;
let m = await meter();
await m.hit(event("a.png"));
await m.hit(event("thumb.png", true), true);
await m.alarm();
assert.equal(ingested.length, 0);
const outbox = storage.get("outbox") as number[];
assert.equal(outbox.length, 1);
assert.equal((storage.get(`outbox:${outbox[0]}:p`) as unknown[]).length, 1);
assert.equal((storage.get(`outbox:${outbox[0]}:q`) as unknown[]).length, 1);

// After an eviction, Axiom back: the old window is resent first, then the new.
axiomDown = false;
m = await meter();
await m.hit(event("b.png"));
await m.alarm();
assert.equal(ingested.length, 2);
assert.deepEqual(
  ingested[0].map((r) => [r.event_id, r.quiet, r.cdn_requests]),
  [
    [`${outbox[0]}-p0`, false, 1],
    [`${outbox[0]}-q0`, true, 0],
  ],
);
assert.equal(ingested[1].length, 1);
assert.deepEqual(storage.get("outbox"), []);
assert.equal(
  [...storage.keys()].filter((k) => k.startsWith("outbox:")).length,
  0,
);

console.log("usage-meter-outbox: ok");
