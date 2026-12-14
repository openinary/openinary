// UsageMeter.refused: the 402s behind the dashboard's red bar. Counted per
// UTC day, and the start of the current block has to survive an eviction, or
// "files not loading for 3 d" would restart from zero whenever the object
// is recycled.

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
const { UsageMeter } = await import("./usage-meter.js");
const { deliveryEvent } = await import("./lib/delivery-log.js");

const storage = new Map<string, unknown>();
async function meter() {
  let ready: Promise<unknown> = Promise.resolve();
  const ctx = {
    id: { name: "user_1" },
    storage: {
      get: async (key: string) => storage.get(key),
      put: async (key: string, value: unknown) => void storage.set(key, value),
      delete: async (key: string | string[]) => {
        for (const k of [key].flat()) storage.delete(k);
      },
      list: async ({ prefix, start, end }: { prefix: string; start?: string; end?: string }) =>
        new Map(
          [...storage]
            .filter(([k]) => k.startsWith(prefix) && (!start || k >= start) && (!end || k < end))
            .sort(([a], [b]) => a.localeCompare(b)),
        ),
      getAlarm: async () => null,
      setAlarm: async () => {},
    },
    blockConcurrencyWhile: (fn: () => Promise<unknown>) => (ready = fn()),
  };
  const instance = new UsageMeter(ctx as never, {} as never);
  await ready;
  return instance;
}

const DAY = 86_400_000;
const today = Math.floor(Date.now() / DAY) * DAY;
const at = (t: number, status: number) =>
  deliveryEvent({ now: t, bucketId: "b", path: "a.png", kind: "image", cache: "NONE", status });

let m = await meter();
await m.hit(at(today - DAY + 1000, 402));
await m.hit(at(today - DAY + 2000, 402));
await m.hit(at(today + 1000, 402));
await m.hit(at(today + 2000, 404));
let r = await m.refused(today - 2 * DAY);
assert.equal(r.since, today - DAY + 1000, "the first 402 opens the block");
assert.deepEqual(r.days, [{ day: today - DAY, n: 2 }, { day: today, n: 1 }], "402s only, per UTC day");

// After an eviction: since comes back from storage (the counts not yet
// persisted are lost with the window, as the deliveries' own are).
m = await meter();
r = await m.refused(today - 2 * DAY);
assert.equal(r.since, today - DAY + 1000, "the block start survives an eviction");

// A delivery that went out ends the block.
await m.hit(deliveryEvent({ now: today + 3000, bucketId: "b", path: "a.png", kind: "image", cache: "HIT", status: 200 }));
assert.equal((await m.refused(today)).since, null);
assert.equal((await meter().then((x) => x.refused(today))).since, null, "and stays ended after an eviction");

console.log("usage-meter-refused: ok");
