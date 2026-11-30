import type { CloudStorage } from "./cloud-storage";
import type { VideoJobStore } from "../video/queue-store";
import { deleteCachedFiles } from "../cache";
import { invalidateListingCache } from "./listing-cache";
import logger, { serializeError } from "../logger";

export interface OriginalChangedResult {
  localCacheFilesDeleted: number;
  cloudCacheFilesDeleted: number;
  jobsDeleted: number;
  errors: string[];
}

const reason = (error: unknown) => (error instanceof Error ? error.message : "Unknown error");

/**
 * Forgets what was derived from an original whose bytes or path changed
 * (upload, rename, move, delete, invalidate): the remembered existence
 * checks, the local derivatives and the bucket listing. `jobs` also deletes
 * its video jobs, `derivatives` its derivatives in the bucket. Failures are
 * collected, never thrown: the original has already changed.
 */
export async function originalChanged(
  storage: CloudStorage | null,
  cacheDir: string,
  filePath: string,
  also: { jobs?: VideoJobStore; derivatives?: boolean } = {},
): Promise<OriginalChangedResult> {
  const result: OriginalChangedResult = {
    localCacheFilesDeleted: 0,
    cloudCacheFilesDeleted: 0,
    jobsDeleted: 0,
    errors: [],
  };
  const fail = (what: string, error: unknown) => {
    result.errors.push(`Failed to delete ${what}: ${reason(error)}`);
    logger.error({ error: serializeError(error), filePath }, `Failed to delete ${what}`);
  };

  if (also.jobs) {
    try {
      result.jobsDeleted = await also.jobs.deleteJobsByFilePath(filePath);
    } catch (error) {
      fail("jobs", error);
    }
  }
  try {
    result.localCacheFilesDeleted = await deleteCachedFiles(cacheDir, filePath);
  } catch (error) {
    fail("local cache", error);
  }
  if (storage) {
    if (also.derivatives) {
      try {
        result.cloudCacheFilesDeleted = await storage.deleteAllCachedTransformations(filePath);
      } catch (error) {
        fail("cloud cache", error);
      }
    }
    storage.invalidateAllCacheEntries(filePath);
    invalidateListingCache(storage);
  }
  return result;
}
