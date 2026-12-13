import { type Database, kvGet, kvSet } from "./db";

/** The per-key request limit Better Auth's apiKey plugin enforces. */
export type ApiKeyRateLimit = {
  enabled: boolean;
  /** Window in milliseconds. */
  timeWindow: number;
  /** Requests a key may make per window. */
  maxRequests: number;
};

export const DEFAULT_API_KEY_RATE_LIMIT: ApiKeyRateLimit = {
  enabled: true,
  timeWindow: 60_000,
  maxRequests: 100,
};

/** app_state key holding the limit last written to the keys' rows. */
const APPLIED_KEY = "api_key_rate_limit_applied";

function positiveInt(name: string, raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  const value = Number(raw);
  if (Number.isInteger(value) && value >= 0) return value;
  console.warn(`Ignoring ${name}=${raw}: expected a whole number of 0 or more.`);
  return undefined;
}

/**
 * The API key rate limit, from API_KEY_RATE_LIMIT_MAX (requests per window,
 * 0 turns the limit off) and API_KEY_RATE_LIMIT_WINDOW_MS. Either one unset,
 * or invalid, keeps its default.
 */
export function readApiKeyRateLimit(env: Record<string, string | undefined> = process.env): ApiKeyRateLimit {
  const max = positiveInt("API_KEY_RATE_LIMIT_MAX", env.API_KEY_RATE_LIMIT_MAX);
  let window = positiveInt("API_KEY_RATE_LIMIT_WINDOW_MS", env.API_KEY_RATE_LIMIT_WINDOW_MS);
  if (window === 0) {
    console.warn("Ignoring API_KEY_RATE_LIMIT_WINDOW_MS=0: a window must be at least 1 ms.");
    window = undefined;
  }
  if (max === 0) return { ...DEFAULT_API_KEY_RATE_LIMIT, enabled: false };
  return {
    enabled: true,
    maxRequests: max ?? DEFAULT_API_KEY_RATE_LIMIT.maxRequests,
    timeWindow: window ?? DEFAULT_API_KEY_RATE_LIMIT.timeWindow,
  };
}

/**
 * Better Auth copies the limit onto each key's row when the key is created
 * and enforces the row, so a new limit alone would only reach new keys. This
 * moves every key still on the limit last applied (the default, the first
 * time) to `limit`, and records `limit` as applied. A key whose row was
 * changed by hand is left alone, and unsetting the variables moves the keys
 * back to the default on the next start.
 *
 * A disabled limit writes nothing: the plugin then skips every key, and the
 * rows keep the limit that returns when it is turned on again.
 */
export async function syncApiKeyRateLimits(
  db: Database,
  limit: ApiKeyRateLimit = readApiKeyRateLimit(),
): Promise<number> {
  if (!limit.enabled) return 0;
  const stored = await kvGet(db, APPLIED_KEY);
  let previous = DEFAULT_API_KEY_RATE_LIMIT;
  if (stored) {
    try {
      previous = { ...previous, ...JSON.parse(stored) };
    } catch {
      // Unreadable: treat the keys as on the default.
    }
  }
  let moved = 0;
  if (
    previous.maxRequests !== limit.maxRequests ||
    previous.timeWindow !== limit.timeWindow
  ) {
    const result = await db
      .updateTable("apiKey")
      .set({ rateLimitMax: limit.maxRequests, rateLimitTimeWindow: limit.timeWindow })
      .where("rateLimitMax", "=", previous.maxRequests)
      .where("rateLimitTimeWindow", "=", previous.timeWindow)
      .executeTakeFirst();
    moved = Number(result.numUpdatedRows);
  }
  await kvSet(
    db,
    APPLIED_KEY,
    JSON.stringify({ maxRequests: limit.maxRequests, timeWindow: limit.timeWindow }),
  );
  return moved;
}
