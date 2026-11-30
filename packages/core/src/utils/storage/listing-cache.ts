type ListedObject = { key: string; size?: number; lastModified?: Date };

const LISTING_CACHE_TTL = 60 * 1000;

type Entry = { promise: Promise<ListedObject[]>; timestamp: number };

// Keyed by `owner`, the bucket's storage client: one process serves several
// buckets.
const entries = new Map<object, Entry>();
const SHARED = {};

/**
 * Returns the cached full bucket listing, fetching it at most once per TTL.
 * The promise itself is cached so concurrent callers (e.g. GET /storage and
 * GET /storage/stats firing together on dashboard load) share one S3 fan-out.
 */
export function getCachedFullListing(
  fetcher: () => Promise<ListedObject[]>,
  owner: object = SHARED,
): Promise<ListedObject[]> {
  const entry = entries.get(owner);
  if (entry && Date.now() - entry.timestamp < LISTING_CACHE_TTL) {
    return entry.promise;
  }

  const current: Entry = { promise: fetcher(), timestamp: Date.now() };
  entries.set(owner, current);

  current.promise.catch(() => {
    if (entries.get(owner) === current) entries.delete(owner);
  });

  return current.promise;
}

/** Drops `owner`'s listing, or every bucket's when no owner is given. */
export function invalidateListingCache(owner?: object): void {
  if (owner) entries.delete(owner);
  else entries.clear();
}
