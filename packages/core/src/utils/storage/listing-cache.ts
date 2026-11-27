type ListedObject = { key: string; size?: number; lastModified?: Date };

const LISTING_CACHE_TTL = 60 * 1000;

type Entry = { promise: Promise<ListedObject[]>; timestamp: number };

// Module-level: storage.ts and upload.ts each create their own CloudStorage
// instance, so the cache cannot live on the class. Keyed by `owner` (the
// storage client) since one process serves several buckets; invalidation
// clears every bucket's entry, which only ever costs a refetch.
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

export function invalidateListingCache(): void {
  entries.clear();
}
