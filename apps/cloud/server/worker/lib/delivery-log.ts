// What one publicly served asset looks like in the activity log, and the
// rules deciding whether it cost the customer anything.
//
// Free of Worker/DB imports so every rule below can be asserted under plain
// node (see delivery-log.test.ts). These are money decisions: the numbers a
// row carries here are the same numbers UsageMeter reports to Autumn, so a
// disagreement between this file and the dashboard is a disagreement between
// the dashboard and the invoice.

/**
 * Single-letter keys on purpose. 500 of these are held per account and
 * written to Durable Object storage once per flush window, and the same JSON
 * also what a failed Axiom batch is kept as in the outbox - full names
 * roughly double both. The expansion into something readable happens once,
 * in the UI and in axiomRows below.
 */
export type DeliveryEvent = {
  /** Epoch ms. */
  t: number;
  /** Bucket id, so the UI can show which bucket served it. */
  b: string;
  /** Path within the bucket, truncated to PATH_MAX. */
  p: string;
  k: DeliveryKind;
  c: CacheOutcome;
  /** HTTP status actually returned to the caller. */
  s: number;
  /** cdn_requests charged for this delivery: 0 or 1. */
  cdn: 0 | 1;
  /**
   * image_transformations charged for this delivery. Always 0: a delivery
   * that makes a derivative is answered with a 202 and delivers nothing, and
   * transformations are billed by UsageMeter once the derivative lands. Kept
   * because stored log segments and the activity tab read it.
   */
  img: 0;
  /**
   * The transform segment the URL asked for (`w_400,c_fill`), truncated to
   * TRANSFORM_MAX. Axiom only, so we can see which parameters customers use:
   * never persisted (see withoutTransform), because the stored log segment
   * already sits near the 128 KiB a storage value may hold.
   */
  x?: string;
};

export type DeliveryKind = "image" | "video" | "other";
/**
 * HIT - served from the R2 transform cache. MISS - the container ran.
 * NONE - nothing was served.
 *
 * ORIGINAL - the source file was served in place of a derivative, which
 * happens for two unrelated reasons. Quota is spent (see
 * serveOriginalFallback): the customer still gets bytes and still pays one
 * CDN request. Or a video transform is mid-encode and core streams the source
 * as a stopgap: that one is `quiet`, so it reaches Axiom but never the
 * customer's tab. `cdn` carries the difference, not this field.
 */
export type CacheOutcome = "HIT" | "MISS" | "ORIGINAL" | "NONE";

/**
 * How many deliveries the activity tab shows. Also the ceiling on what one
 * UsageMeter window may persist, which keeps a segment inside the 128 KiB a
 * single storage value may hold.
 */
export const MAX_EVENTS = 500;

// Long enough for a real nested path, short enough that 500 rows stay well
// inside the 128 KiB a single Durable Object storage value may hold.
const PATH_MAX = 120;
const TRANSFORM_MAX = 120;

// What counts as one delivery (the opening range of a playback, one per
// viewer per 15s) is @openinary/core/url's isOpeningRange and seenRecently,
// shared with the self-hosted log. The activity log applies those rules before
// recording anything, not just before billing: a log that showed every seek
// would show six lines against one charge.

/**
 * Whether this delivery is our own dashboard fetching an asset to show its
 * owner, rather than an asset served to the public. Such a request is marked
 * quiet by the caller: no charge, and no line in the customer's activity tab.
 *
 * cdn/serve.ts's isDashboardThumb only recognises the four transform
 * segments @openinary/ui builds grid thumbnails from. Its asset-details panel
 * asks for the bare `/t/{path}` - no transform segment, so that test is false
 * - and every asset opened in the media library was therefore billed one
 * cdn_request and written into the log as a public delivery. Which also meant
 * the Get started checklist's "serve your first request" ticked itself the
 * moment the user clicked a file.
 *
 * `origin` covers @openinary/ui's fetches, `referer` the <img> the panel
 * renders (cross-origin, so the default referrer policy sends the origin
 * alone). A customer's own site sends its own origin on both, so none of
 * their traffic is caught here. Spoofable, in that someone could send our
 * origin to avoid being billed a fraction of a cent for traffic of their own
 * while breaking their own referrer analytics to do it.
 */
export function isDashboardTraffic(
  origin: string | null,
  referer: string | null,
  dashboardOrigin: string | undefined,
): boolean {
  const source = origin ?? referer;
  if (!source || !dashboardOrigin) return false;
  try {
    return new URL(source).origin === new URL(dashboardOrigin).origin;
  } catch {
    // Either header can arrive malformed, and "null" is a real Origin value
    // browsers send from sandboxed contexts. Neither is our dashboard.
    return false;
  }
}

/**
 * Whether a response actually delivered the asset. Anything else - a quota
 * 402, an account 429, a 404, a container 500 - is recorded with zero usage,
 * because the customer received no bytes and must not pay for the attempt.
 */
export function isDelivered(status: number): boolean {
  return (status >= 200 && status < 300) || status === 304;
}

export function deliveryEvent(input: {
  now: number;
  bucketId: string;
  path: string;
  kind: DeliveryKind;
  cache: CacheOutcome;
  status: number;
  /**
   * Kept out of the customer's activity tab and charged nothing. Still shipped
   * to Axiom (flagged quiet), which is where we watch what the product itself is doing.
   *
   * Two sources, both traffic the customer did not ask for:
   *
   * - our own dashboard fetching its grid thumbnails, matching the /thumbnail
   *   upload route that already absorbs this cost deliberately;
   * - the untransformed original core streams back while a transcode is still
   *   encoding, whose count is set by our cache headers and our encode speed
   *   rather than by anything the viewer did.
   *
   * Both have to be zero rather than merely hidden, or the customer's CDN
   * count would exceed the sum of every line they can see, and the difference
   * would be traffic they never caused.
   */
  quiet?: boolean;
  transform?: string;
}): DeliveryEvent {
  const delivered = isDelivered(input.status) && !input.quiet;
  return {
    ...(input.transform ? { x: input.transform.slice(0, TRANSFORM_MAX) } : {}),
    t: input.now,
    b: input.bucketId,
    p: input.path.slice(0, PATH_MAX),
    k: input.kind,
    c: input.cache,
    s: input.status,
    cdn: delivered ? 1 : 0,
    img: 0,
  };
}

/**
 * The events as they may be stored: without the transform. 500 worst-case
 * events already serialize to about 112 KiB of the 128 KiB one Durable Object
 * value may hold, so the transform rides to Axiom from memory only. A window
 * resent from the outbox arrives without it.
 */
export function withoutTransform(events: DeliveryEvent[]): DeliveryEvent[] {
  return events.map(({ x: _x, ...event }) => event);
}

/** Newest last, capped at `max` by dropping from the front. */
export function appendCapped<T>(list: T[], item: T, max: number): T[] {
  list.push(item);
  return list.length > max ? list.slice(list.length - max) : list;
}

// --- Axiom (native ingest API, flat JSON rows) ---

/**
 * One row of the Axiom delivery dataset. Flat and fully named, because these
 * are the columns the APL queries filter on (lib/reconcile.ts, and later the customer
 * activity view) - Axiom stores and compresses them per column, so the long
 * names cost nothing like what they would in Durable Object storage.
 *
 * This dataset is the record of what was delivered: every unit UsageMeter
 * reports to Autumn as cdn_requests has a row here with cdn_requests = 1, and
 * the daily reconciliation (worker/lib/reconcile.ts) checks exactly that.
 */
export type AxiomDeliveryRow = {
  /** ISO 8601. The delivery's own time, not when the batch was shipped. */
  _time: string;
  /**
   * Unique per account. Neither Axiom's ingest nor our retry is idempotent,
   * so a batch resent after an ambiguous failure lands twice; every query
   * that counts deliveries de-duplicates on (user_id, event_id).
   */
  event_id: string;
  user_id: string;
  bucket_id: string;
  path: string;
  kind: DeliveryKind;
  cache: CacheOutcome;
  status: number;
  level: "info" | "warn" | "error";
  cdn_requests: 0 | 1;
  image_transformations: 0;
  /**
   * Our own traffic (dashboard thumbnails, the stopgap original during an
   * encode): always cdn_requests 0, and never shown to the customer.
   */
  quiet: boolean;
  /** The URL's transform segment, when it had one and the row came from memory. */
  transform?: string;
};

function levelOf(status: number): AxiomDeliveryRow["level"] {
  if (status >= 500) return "error";
  if (status >= 400) return "warn";
  return "info";
}

/**
 * The rows for one UsageMeter window. `batch` is the window's id (the epoch
 * ms its alarm ran at): the event ids derive from it and from each event's
 * position, so the same window re-sent from the outbox carries the same ids.
 */
export function axiomRows(
  userId: string,
  batch: number,
  events: DeliveryEvent[],
  quiet: DeliveryEvent[],
): AxiomDeliveryRow[] {
  const row = (event: DeliveryEvent, id: string, isQuiet: boolean): AxiomDeliveryRow => ({
    _time: new Date(event.t).toISOString(),
    event_id: id,
    user_id: userId,
    bucket_id: event.b,
    path: event.p,
    kind: event.k,
    cache: event.c,
    status: event.s,
    level: levelOf(event.s),
    // Quiet events already carry 0 (deliveryEvent), but the outbox outlives
    // deploys, so the invariant is enforced where the row is made too.
    cdn_requests: isQuiet ? 0 : event.cdn,
    image_transformations: 0,
    quiet: isQuiet,
    ...(event.x ? { transform: event.x } : {}),
  });
  return [
    ...events.map((event, i) => row(event, `${batch}-p${i}`, false)),
    ...quiet.map((event, i) => row(event, `${batch}-q${i}`, true)),
  ];
}

/**
 * When the account's current run of quota refusals began, after `event`:
 * set by the first 402, kept through the ones after it, cleared by the first
 * delivery that went out. Feeds the dashboard's "files not loading for 3 d"
 * bar, so a refusal of anything else (a 404, a 429) leaves it alone.
 */
export function blockedSince(prev: number | null, event: Pick<DeliveryEvent, "t" | "s" | "cdn">): number | null {
  if (event.s === 402) return prev ?? event.t;
  return event.cdn > 0 ? null : prev;
}
