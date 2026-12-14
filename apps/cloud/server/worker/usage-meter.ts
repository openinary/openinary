import { DurableObject } from "cloudflare:workers";
import { type CustomerData, trackFeature } from "../shared/autumn.js";
import { getFeatureBalance, storageMbDelta } from "./lib/billing.js";
import { seenRecently, splitTransformPath } from "@openinary/core/url";
import { axiomIngestEnabled, ingestRows } from "./axiom.js";
import {
  appendCapped,
  axiomRows,
  type DeliveryEvent,
  MAX_EVENTS,
  withoutTransform,
  blockedSince,
} from "./lib/delivery-log.js";
import { writeBlocked } from "./owner-cache.js";

// How long counts and log lines may exist only in this instance's memory.
// Bounded by eviction, not by cost: an idle Durable Object is dropped from
// memory after roughly ten seconds, and anything not yet written is gone with
// it. An earlier version batched for a whole minute and lost every delivery an
// account made unless its traffic was continuous - the log looked like it was
// deleting itself, and sparse accounts were never billed at all.
const PERSIST_INTERVAL_MS = 5_000;

// How long usage may sit here before Autumn hears about it. Unlike the persist
// interval this one is free to be long: the data is already durable, and the
// dashboard reads what hasn't flushed yet straight off this object (see
// pending()), so a customer never waits on it to see a current number.
const FLUSH_INTERVAL_MS = 60_000;
// Used instead of the above once an account is within FAST_FLUSH_MARGIN of a
// cap. Blocking is the only thing that needs a short window, and only for the
// handful of accounts about to be blocked.
const FAST_FLUSH_INTERVAL_MS = 10_000;
const FAST_FLUSH_MARGIN = 1_000;

/**
 * How long a launched transform may stay unconfirmed before it is written off
 * as failed and billed to nobody. A cold container has been measured at ~15s
 * for one image, so this is that with room to spare rather than a guess about
 * the encoder.
 */
const TRANSFORM_CONFIRM_MS = 5 * 60_000;

// How often the unconfirmed set is re-checked. One R2 head per key per tick,
// and the overwhelming majority confirm on the first one - only a container
// that is genuinely slow costs a second look.
const TRANSFORM_RECHECK_MS = 30_000;

// Ceiling on unconfirmed transforms held at once. Reached only if an account
// launches thousands inside one confirm window while every one of them fails;
// past it the oldest are dropped unbilled, which is the safe direction.
const MAX_UNCONFIRMED = 500;

const DAY_MS = 86_400_000;
// The Home's "Most delivered": one storage value per UTC day, file -> count,
// merged in at each persist tick (never per delivery). Capped so a value stays
// far inside the 128 KiB a Durable Object value may hold; past the cap the
// least delivered files of that day are dropped, which never touches the top.
const TOP_PATHS_PER_DAY = 400;
const TOP_RETENTION_DAYS = 35;

// The Axiom outbox: windows whose rows Axiom did not accept, kept and resent
// so the delivery dataset stays a complete record (the daily reconciliation
// against Autumn depends on it). Retried this often while anything is owed...
const OUTBOX_RETRY_MS = 5 * 60_000;
// ...this many windows per alarm, oldest first...
const OUTBOX_RESEND_PER_ALARM = 20;
// ...and at most this many windows kept (a busy account opens about one per
// 5s of traffic, so ~2.7 hours of solid traffic, days for a typical one).
// Past it the oldest are dropped and the reconciliation reports the gap.
const OUTBOX_MAX_BATCHES = 2_000;

/** Counters that have to outlive an eviction; written as one row. */
type MeterState = { count: number; flushDueAt: number };

/** R2 key of a launched transform -> when it was launched (epoch ms). */
type Unconfirmed = Record<string, number>;

// One instance per user (see meterFor in lib/meter.ts), absorbing
// every /b/* hit for that account and reporting the total to Autumn on a timer
// instead of one API call per CDN request. `hit()` runs off the response path
// (always called via ctx.waitUntil), so it adds no latency to the request that
// triggered it.
//
// Storage is still never touched per hit - that write was the single most
// expensive part of serving a cached asset, at $1.00 per million rows written,
// more than the Worker invocation, the KV read and the R2 GET put together.
// Instead it is touched once per PERSIST_INTERVAL_MS of activity, so its cost
// tracks how long an account is active rather than how much traffic it serves:
// a few rows per five seconds, whether that window held one delivery or a
// thousand.
export class UsageMeter extends DurableObject<Env> {
  #count = 0;
  #pending: DeliveryEvent[] = [];
  // Shipped to Axiom (flagged quiet), then dropped. Never persisted and never
  // returned by recent() - see DeliveryContext.quiet in cdn/serve.ts for what
  // lands here. Losing a window of it to an eviction costs observability, not
  // money, which is why it is the one thing here that does not earn a storage
  // write - unless Axiom refuses it, when it rides in the outbox with the rest.
  #quiet: DeliveryEvent[] = [];
  // Ids (epoch ms) of the windows waiting in the Axiom outbox, oldest first.
  // Their events sit under outbox:{id}:p and outbox:{id}:q - two keys, so
  // each stays inside the 128 KiB a value may hold.
  #outbox: number[] = [];
  #buckets: string[] = [];
  // Last time each viewer opened each asset, for the re-open collapsing in
  // hit(). Memory only, and deliberately so: this exists to stop a duplicate
  // charge worth a fraction of a cent, which is not worth the storage write per
  // delivery that the rest of this class goes out of its way to avoid.
  #seen = new Map<string, number>();
  // Deliveries per UTC day and "bucket\npath" not yet merged into storage.
  #paths = new Map<number, Map<string, number>>();
  // Quota refusals (402) per UTC day not yet merged into storage, and when the
  // current run of them began: the dashboard's "files not loading" bar.
  #refused = new Map<number, number>();
  #blockedSince: number | null = null;
  #prunedTopDay = 0;
  #flushDueAt = 0;
  #flushMs = FLUSH_INTERVAL_MS;
  /** When the alarm is currently set for, or null if none is pending. */
  #alarmAt: number | null = null;
  // Transforms launched but not yet known to have worked. Persisted, because
  // the whole point is to outlive the request that launched them - that
  // request is long gone by the time the container answers.
  #unconfirmed: Unconfirmed = {};
  // Whether this account has ever received an upload carrying a presigned
  // token, i.e. one their own app sent rather than one dropped into our
  // dashboard. Onboarding, not money - see markApiUpload.
  #apiUpload = false;
  // Whether the account has been through the first-run questionnaire. Same
  // reasoning as #apiUpload: per-account, read with the Get started state,
  // one write ever.
  #onboarded = false;
  // Whether this account has ever had a billable delivery: the Get started
  // checklist's "Serve it back". Only here so hit() can say "first" once.
  // ponytail: accounts that delivered before this flag existed report one
  // spurious first delivery; funnels anchored on signup never include them.
  #delivered = false;
  // Bytes of originals metered since this counter existed. Only differences
  // of it are ever billed (see trackStorage), so it needs no backfill.
  #storageBytes = 0;

  constructor(ctx: DurableObjectState<Env>, env: Env) {
    super(ctx, env);
    // Nothing may observe a half-restored instance, so this has to finish
    // before the first hit() or alarm() is dispatched. The log segments are
    // deliberately not read here: only recent() needs them, and it reads them
    // on demand rather than making every delivery pay for the list.
    ctx.blockConcurrencyWhile(async () => {
      this.#buckets = (await ctx.storage.get<string[]>("buckets")) ?? [];
      const state = await ctx.storage.get<MeterState>("meter");
      this.#count = state?.count ?? 0;
      this.#flushDueAt = state?.flushDueAt ?? 0;
      this.#unconfirmed =
        (await ctx.storage.get<Unconfirmed>("unconfirmed")) ?? {};
      this.#apiUpload = (await ctx.storage.get<boolean>("apiUpload")) ?? false;
      this.#onboarded = (await ctx.storage.get<boolean>("onboarded")) ?? false;
      this.#delivered = (await ctx.storage.get<boolean>("delivered")) ?? false;
      this.#storageBytes = (await ctx.storage.get<number>("storageBytes")) ?? 0;
      this.#blockedSince = (await ctx.storage.get<number>("blockedSince")) ?? null;
      this.#outbox = (await ctx.storage.get<number[]>("outbox")) ?? [];
      this.#alarmAt = await ctx.storage.getAlarm();
    });
  }

  /**
   * Records that a transform was just handed to the container, to be billed
   * once it is known to have produced something.
   *
   * The Worker cannot do this itself. It answers 202 immediately and stops
   * existing, while the container builds the whole image before replying - so
   * the promise the Worker would have billed off never settles, and nothing
   * was ever charged for an image transformation. This object outlives the
   * request, so it can wait.
   *
   * `key` is the R2 key the derivative will land under (legacyCloudKey, as
   * cdn/serve.ts computes it). Its presence at confirm time is the proof of success:
   * core writes the object before it answers, so an object under that key
   * means the work happened - no matter what became of the HTTP response.
   */
  async transformLaunched(key: string): Promise<void> {
    const now = Date.now();
    // Same key twice is one derivative, so it stays one charge - two callers
    // racing for the same miss must not bill twice.
    if (this.#unconfirmed[key] === undefined) this.#unconfirmed[key] = now;

    const keys = Object.keys(this.#unconfirmed);
    if (keys.length > MAX_UNCONFIRMED) {
      for (const stale of keys
        .sort((a, b) => this.#unconfirmed[a] - this.#unconfirmed[b])
        .slice(0, keys.length - MAX_UNCONFIRMED)) {
        delete this.#unconfirmed[stale];
      }
    }

    await this.ctx.storage.put("unconfirmed", this.#unconfirmed);
    // Deliberately not the persist tick: heading R2 before the container has
    // had time to write only finds nothing and costs a lookup.
    await this.#arm(now + TRANSFORM_RECHECK_MS);
  }

  /**
   * @param dedupeKey Identifies viewer + asset. A second delivery under the
   * same key inside the dedupe window is the same viewing re-opening the
   * stream, so it is dropped outright rather than logged with cdn 0 - the
   * activity tab applies the same rule as the invoice, or a customer reading
   * two lines against one charge would be right to call it overbilling.
   * @returns true for the account's first billable delivery ever.
   */
  async hit(
    event: DeliveryEvent,
    quiet = false,
    dedupeKey?: string,
  ): Promise<boolean> {
    if (dedupeKey && seenRecently(this.#seen, dedupeKey, Date.now()))
      return false;

    if (quiet) {
      this.#quiet = appendCapped(this.#quiet, event, MAX_EVENTS);
    } else {
      // event.cdn is 0 for anything that failed to deliver bytes - a quota
      // 402, an account 429, a 404. Those still belong in the log (the
      // customer has to be able to see them) but must never reach Autumn.
      this.#count += event.cdn;
      this.#pending = appendCapped(this.#pending, event, MAX_EVENTS);
      if (event.cdn > 0) {
        const day = Math.floor(event.t / DAY_MS) * DAY_MS;
        const file = splitTransformPath(event.p).filePath || event.p;
        const key = `${event.b}\n${file}`;
        let today = this.#paths.get(day);
        if (!today) this.#paths.set(day, (today = new Map()));
        today.set(key, (today.get(key) ?? 0) + 1);
      }
      if (event.s === 402) {
        const day = Math.floor(event.t / DAY_MS) * DAY_MS;
        this.#refused.set(day, (this.#refused.get(day) ?? 0) + 1);
      }
      // Written only when a run of refusals starts or ends, not per request.
      const since = blockedSince(this.#blockedSince, event);
      if (since !== this.#blockedSince) {
        this.#blockedSince = since;
        if (since === null) await this.ctx.storage.delete("blockedSince");
        else await this.ctx.storage.put("blockedSince", since);
      }
    }
    const first = !quiet && event.cdn > 0 && !this.#delivered;
    if (first) {
      this.#delivered = true;
      await this.ctx.storage.put("delivered", true);
    }

    const now = Date.now();
    if (this.#flushDueAt === 0) this.#flushDueAt = now + this.#flushMs;

    if (!this.#buckets.includes(event.b)) {
      this.#buckets.push(event.b);
      // Rare (once per bucket per instance lifetime) and alarm() needs it to
      // know which KV keys carry the block flag, so this one is not batched.
      await this.ctx.storage.put("buckets", this.#buckets);
    }

    await this.#arm(now + PERSIST_INTERVAL_MS);
    return first;
  }

  /**
   * Meters a change in stored originals, in bytes: positive on upload or
   * copy, negative on delete.
   *
   * Autumn counts whole megabytes, and rounding each upload and each delete on
   * its own drifted: a batch upload rounded the total, its files were then
   * deleted one by one and each rounded again. Billing only the change in the
   * rounded running total makes every sequence of uploads and deletes add up
   * to the rounding of their sum. Serialized by this object, so concurrent
   * uploads cannot interleave their deltas.
   */
  async trackStorage(bytes: number, customer: CustomerData = {}): Promise<void> {
    const userId = this.ctx.id.name;
    if (!userId || bytes === 0) return;
    const mb = storageMbDelta(this.#storageBytes, bytes);
    this.#storageBytes += bytes;
    await this.ctx.storage.put("storageBytes", this.#storageBytes);
    try {
      await trackFeature(userId, "storage_mb", mb, customer);
    } catch (error) {
      // Not retried: Autumn's track is not idempotent.
      console.error("%s", `Failed to meter ${mb} MB of storage`, error);
    }
  }

  /**
   * Stops the flush writing this bucket's block state. Called when the bucket
   * is deleted: the flush writes every bucket the account ever served through,
   * and would otherwise put the deleted one back into the owner cache.
   */
  async forgetBucket(bucketId: string): Promise<void> {
    if (!this.#buckets.includes(bucketId)) return;
    this.#buckets = this.#buckets.filter((id) => id !== bucketId);
    await this.ctx.storage.put("buckets", this.#buckets);
  }

  /**
   * The activity tab's data: the persisted log plus the current window's
   * not-yet-persisted deliveries.
   */
  async recent(): Promise<{ events: DeliveryEvent[]; pendingCdn: number }> {
    const stored = await this.#storedEvents();
    return {
      events: [...stored, ...this.#pending].slice(-MAX_EVENTS),
      pendingCdn: this.#count,
    };
  }

  /**
   * The files delivered most since `since` (epoch ms), most first, from the
   * stored days plus what this window has not persisted yet.
   */
  async topPaths(since: number, limit: number): Promise<{ b: string; p: string; n: number }[]> {
    const from = Math.floor(since / DAY_MS) * DAY_MS;
    const stored = await this.ctx.storage.list<Record<string, number>>({
      prefix: "top:",
      start: `top:${from}`,
    });
    const totals = new Map<string, number>();
    const add = (key: string, n: number) => totals.set(key, (totals.get(key) ?? 0) + n);
    for (const counts of stored.values()) for (const [key, n] of Object.entries(counts)) add(key, n);
    for (const [day, counts] of this.#paths) {
      if (day >= from) for (const [key, n] of counts) add(key, n);
    }
    return [...totals]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, limit)
      .map(([key, n]) => {
        const at = key.indexOf("\n");
        return { b: key.slice(0, at), p: key.slice(at + 1), n };
      });
  }

  /**
   * Requests refused at a quota (402) per UTC day since `since`, from the
   * stored days plus this window, and when the current run of refusals began
   * (null once a delivery went out again).
   */
  async refused(since: number): Promise<{ since: number | null; days: { day: number; n: number }[] }> {
    const from = Math.floor(since / DAY_MS) * DAY_MS;
    const stored = await this.ctx.storage.list<number>({ prefix: "refused:", start: `refused:${from}` });
    const days = new Map<number, number>();
    for (const [key, n] of stored) days.set(Number(key.slice("refused:".length)), n);
    for (const [day, n] of this.#refused) if (day >= from) days.set(day, (days.get(day) ?? 0) + n);
    return {
      since: this.#blockedSince,
      days: [...days].sort((a, b) => a[0] - b[0]).map(([day, n]) => ({ day, n })),
    };
  }

  /**
   * Just the count Autumn has not been told about yet. Separate from recent()
   * because the plan tab asks for this on every open and needs none of the
   * log: answering from memory avoids listing 500 stored events for a
   * one-integer question. Adding it to the Autumn balance is what makes the
   * dashboard current without shortening the flush interval.
   */
  async pending(): Promise<number> {
    return this.#count;
  }

  /**
   * Records that an upload arrived with a presigned token, which is the one
   * thing that proves a customer's *app* uploaded rather than the customer
   * dropping a file into our dashboard - POST /upload takes both, and only
   * the token path can be reached without our session cookie.
   *
   * Here rather than in a D1 column because this object is already the
   * per-account thing the Get started page reads (see pending()), so it costs
   * no migration and no extra round trip. One storage write per account, ever:
   * the guard makes every upload after the first free.
   * @returns true the first time, so the caller can report it once.
   */
  async markApiUpload(): Promise<boolean> {
    if (this.#apiUpload) return false;
    this.#apiUpload = true;
    await this.ctx.storage.put("apiUpload", true);
    return true;
  }

  async apiUploadSeen(): Promise<boolean> {
    return this.#apiUpload;
  }

  async markOnboarded(): Promise<void> {
    if (this.#onboarded) return;
    this.#onboarded = true;
    await this.ctx.storage.put("onboarded", true);
  }

  async onboarded(): Promise<boolean> {
    return this.#onboarded;
  }

  /**
   * Drops everything this instance holds for the account. Called only when an
   * admin deletes the account outright (see DELETE /admin/users/:userId in
   * routes/admin.ts) - nothing else clears this storage, so a deleted customer's
   * delivery history would otherwise outlive every other trace of them.
   *
   * In-memory state is cleared alongside the storage, and the pending count is
   * discarded rather than flushed: the Autumn customer is being deleted in the
   * same operation, so there is nobody left to bill.
   */
  async wipe(): Promise<void> {
    this.#count = 0;
    this.#pending = [];
    this.#quiet = [];
    this.#buckets = [];
    this.#seen.clear();
    this.#paths.clear();
    this.#refused.clear();
    this.#blockedSince = null;
    this.#unconfirmed = {};
    this.#apiUpload = false;
    this.#onboarded = false;
    this.#delivered = false;
    this.#storageBytes = 0;
    this.#outbox = [];
    this.#flushDueAt = 0;
    this.#alarmAt = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  // Oldest first, matching storage.list's lexicographic key order (the keys
  // embed epoch ms, which stays 13 digits for the next two centuries).
  async #storedEvents(): Promise<DeliveryEvent[]> {
    const segments = await this.ctx.storage.list<DeliveryEvent[]>({
      prefix: "log:",
    });
    return [...segments.values()].flat();
  }

  /**
   * Two jobs on one timer. Making the log durable happens every time and comes
   * first, because a Durable Object storage write is rolled back if the
   * handler throws - anything fallible has to run after the write it must not
   * take down with it, and #flush swallows its own failures for the same
   * reason.
   */
  async alarm(): Promise<void> {
    this.#alarmAt = null;
    const userId = this.ctx.id.name;
    // Guarded before anything is consumed: an early return that had already
    // emptied the buffers would silently destroy a window of usage.
    if (!userId) return;

    const batch = Date.now();
    const events = this.#pending;
    const quiet = this.#quiet;
    this.#pending = [];
    this.#quiet = [];

    await this.#persist(events);
    await this.#confirmTransforms(userId);
    if (Date.now() >= this.#flushDueAt) await this.#flush(userId);
    // Shipped per persist window rather than per Autumn flush, so Axiom is
    // exactly as durable as the log: buffering these for a whole minute meant
    // an eviction dropped them (seen with PostHog Logs, the previous store).
    await this.#ship(userId, batch, events, quiet);

    // Only the Autumn flush can still be owed - everything else is now either
    // durable or sent - so the next alarm is its deadline rather than another
    // persist tick. A delivery arriving before then pulls it forward.
    if (this.#count > 0) await this.#arm(this.#flushDueAt);
    // Transforms still waiting on the container need their own tick, which is
    // sooner than a flush deadline and has to be armed even on an account
    // whose count is zero.
    if (Object.keys(this.#unconfirmed).length > 0)
      await this.#arm(Date.now() + TRANSFORM_RECHECK_MS);
    if (this.#outbox.length > 0) await this.#arm(Date.now() + OUTBOX_RETRY_MS);
  }

  /**
   * Sends this window to Axiom, after first resending what earlier windows
   * still owe. A window Axiom does not take goes to the outbox, kept in the
   * compact single-letter form; one it refuses for good (a 400) is dropped,
   * because resending a malformed payload cannot fix it.
   *
   * Never throws, like everything else in alarm() after #persist.
   */
  async #ship(
    userId: string,
    batch: number,
    events: DeliveryEvent[],
    quiet: DeliveryEvent[],
  ): Promise<void> {
    if (!axiomIngestEnabled()) return;
    try {
      let reachable = true;
      if (this.#outbox.length > 0) reachable = await this.#resendOutbox(userId);
      if (events.length === 0 && quiet.length === 0) return;
      // While Axiom is down, skip straight to the outbox rather than spending
      // a subrequest per window on a call that just failed.
      const outcome = reachable
        ? await ingestRows(axiomRows(userId, batch, events, quiet))
        : "retry";
      if (outcome === "retry") await this.#enqueue(batch, events, quiet);
    } catch (error) {
      console.error("%s", `Axiom shipping failed for ${userId}`, error);
    }
  }

  /** @returns false if Axiom still isn't taking rows. */
  async #resendOutbox(userId: string): Promise<boolean> {
    const due = this.#outbox.slice(0, OUTBOX_RESEND_PER_ALARM);
    const sent: number[] = [];
    let reachable = true;
    for (const id of due) {
      const events = (await this.ctx.storage.get<DeliveryEvent[]>(`outbox:${id}:p`)) ?? [];
      const quiet = (await this.ctx.storage.get<DeliveryEvent[]>(`outbox:${id}:q`)) ?? [];
      const outcome = await ingestRows(axiomRows(userId, id, events, quiet));
      if (outcome === "retry") {
        reachable = false;
        break;
      }
      sent.push(id);
    }
    if (sent.length > 0) {
      await this.ctx.storage.delete(sent.flatMap((id) => [`outbox:${id}:p`, `outbox:${id}:q`]));
      this.#outbox = this.#outbox.filter((id) => !sent.includes(id));
      await this.ctx.storage.put("outbox", this.#outbox);
    }
    return reachable;
  }

  async #enqueue(batch: number, events: DeliveryEvent[], quiet: DeliveryEvent[]): Promise<void> {
    await this.ctx.storage.put({
      [`outbox:${batch}:p`]: withoutTransform(events),
      [`outbox:${batch}:q`]: withoutTransform(quiet),
    });
    this.#outbox.push(batch);
    if (this.#outbox.length > OUTBOX_MAX_BATCHES) {
      const dropped = this.#outbox.splice(0, this.#outbox.length - OUTBOX_MAX_BATCHES);
      await this.ctx.storage.delete(dropped.flatMap((id) => [`outbox:${id}:p`, `outbox:${id}:q`]));
      console.error("%s", `Axiom outbox full for ${this.ctx.id.name}: dropped ${dropped.length} windows`);
    }
    await this.ctx.storage.put("outbox", this.#outbox);
  }

  // setAlarm overwrites, so this only ever moves the alarm earlier: a burst
  // arriving while a distant flush is scheduled gets its own persist tick,
  // and a quiet account keeps the single alarm it already had.
  async #arm(at: number): Promise<void> {
    if (this.#alarmAt !== null && this.#alarmAt <= at) return;
    this.#alarmAt = at;
    await this.ctx.storage.setAlarm(at);
  }

  // One segment per window rather than one row per delivery, plus the counter
  // row, then the oldest segments dropped until the log is back under
  // MAX_EVENTS.
  async #persist(events: DeliveryEvent[]): Promise<void> {
    await this.ctx.storage.put<MeterState>("meter", {
      count: this.#count,
      flushDueAt: this.#flushDueAt,
    });
    await this.#persistPaths();
    await this.#persistRefused();
    if (events.length === 0) return;
    await this.ctx.storage.put(`log:${Date.now()}`, withoutTransform(events));

    const segments = await this.ctx.storage.list<DeliveryEvent[]>({
      prefix: "log:",
    });
    const keys = [...segments.keys()];
    let kept = 0;
    // Walk newest to oldest, keeping segments until MAX_EVENTS is covered;
    // everything older than that is what the tab would never show anyway.
    for (let i = keys.length - 1; i >= 0; i--) {
      if (kept >= MAX_EVENTS) {
        await this.ctx.storage.delete(keys.slice(0, i + 1));
        return;
      }
      kept += segments.get(keys[i])?.length ?? 0;
    }
  }

  // One read and one write per day touched in this window, whatever the
  // traffic. Old days go once per day, here rather than on a timer.
  async #persistPaths(): Promise<void> {
    if (this.#paths.size === 0) return;
    const windows = this.#paths;
    this.#paths = new Map();
    for (const [day, counts] of windows) {
      const key = `top:${day}`;
      const merged = (await this.ctx.storage.get<Record<string, number>>(key)) ?? {};
      for (const [path, n] of counts) merged[path] = (merged[path] ?? 0) + n;
      const entries = Object.entries(merged);
      await this.ctx.storage.put(
        key,
        entries.length > TOP_PATHS_PER_DAY
          ? Object.fromEntries(entries.sort((a, b) => b[1] - a[1]).slice(0, TOP_PATHS_PER_DAY))
          : merged,
      );
    }
    const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
    if (today !== this.#prunedTopDay) {
      this.#prunedTopDay = today;
      const old = await this.ctx.storage.list({
        prefix: "top:",
        end: `top:${today - TOP_RETENTION_DAYS * DAY_MS}`,
      });
      if (old.size) await this.ctx.storage.delete([...old.keys()]);
    }
  }

  // Same shape as #persistPaths: one read and one write per day touched, and
  // days past the retention dropped as they go.
  async #persistRefused(): Promise<void> {
    if (this.#refused.size === 0) return;
    const windows = this.#refused;
    this.#refused = new Map();
    for (const [day, n] of windows) {
      const key = `refused:${day}`;
      await this.ctx.storage.put(key, ((await this.ctx.storage.get<number>(key)) ?? 0) + n);
    }
    const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
    const old = await this.ctx.storage.list({ prefix: "refused:", end: `refused:${today - TOP_RETENTION_DAYS * DAY_MS}` });
    if (old.size) await this.ctx.storage.delete([...old.keys()]);
  }

  /**
   * Heads R2 for every transform still waiting on an answer. An object under
   * the key means the container produced the derivative, whatever became of
   * its HTTP response - core writes before it replies, which is exactly why
   * this is a sounder proof of work done than the response ever was.
   *
   * Anything still missing after TRANSFORM_CONFIRM_MS is written off unbilled.
   * That is the same side #flush errs on: a transform we cannot prove happened
   * stays on our dime.
   */
  async #confirmTransforms(userId: string): Promise<void> {
    const keys = Object.keys(this.#unconfirmed);
    if (keys.length === 0) return;

    const now = Date.now();
    let billed = 0;
    let changed = false;

    await Promise.all(
      keys.map(async (key) => {
        // A failed head is indistinguishable from "not there yet", so it just
        // leaves the key for the next tick rather than writing it off.
        const landed = await this.env.MEDIA_BUCKET.head(key).catch(() => null);
        if (landed) {
          billed += 1;
          delete this.#unconfirmed[key];
          changed = true;
          return;
        }
        if (now - this.#unconfirmed[key] >= TRANSFORM_CONFIRM_MS) {
          delete this.#unconfirmed[key];
          changed = true;
        }
      }),
    );

    if (changed) await this.ctx.storage.put("unconfirmed", this.#unconfirmed);
    if (billed === 0) return;

    try {
      await trackFeature(userId, "image_transformations", billed);
    } catch (error) {
      // Same reasoning as the CDN count below: Autumn's track is not
      // idempotent, so a retry after an ambiguous failure risks billing twice.
      console.error("%s", `Failed to meter ${billed} image transformations`, error);
    }
  }

  /**
   * Reports accumulated hits, then re-checks the balance and writes the
   * verdict into BUCKET_OWNERS (keyed by every bucket this account has sent
   * traffic through) so resolveBucketOwner picks up the block or unblock on
   * its next KV read - no extra request-path lookup.
   *
   * Every step swallows its own failure. This runs after #persist, and an
   * exception here would roll back the log segment that call just wrote,
   * turning a failed Autumn call into lost customer-visible history.
   */
  async #flush(userId: string): Promise<void> {
    const count = this.#count;
    this.#count = 0;
    this.#flushDueAt = Date.now() + this.#flushMs;
    await this.ctx.storage.put<MeterState>("meter", {
      count: 0,
      flushDueAt: this.#flushDueAt,
    });

    if (count > 0) {
      try {
        await trackFeature(userId, "cdn_requests", count);
      } catch (error) {
        // Dropped rather than retried: Autumn's track is not idempotent, so a
        // retry after an ambiguous failure risks billing twice, and erring
        // toward not charging is the correct side to fail on for money.
        console.error("%s", `Failed to meter ${count} CDN requests`, error);
      }
    }

    const { remaining, unlimited } = await getFeatureBalance(
      userId,
      "cdn_requests",
    );
    const blocked = !unlimited && remaining <= 0;
    this.#flushMs =
      !unlimited && remaining < FAST_FLUSH_MARGIN
        ? FAST_FLUSH_INTERVAL_MS
        : FLUSH_INTERVAL_MS;

    try {
      await writeBlocked(
        this.env.BUCKET_OWNERS,
        () => this.#buckets,
        userId,
        blocked,
      );
    } catch (error) {
      console.error("%s", `Failed to write block state for ${userId}`, error);
    }
  }
}
