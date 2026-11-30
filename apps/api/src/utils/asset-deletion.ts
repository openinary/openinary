import fs from "fs";
import path from "path";
import {
  type CloudStorage,
  type EnginePaths,
  type VideoJobStore,
  logger,
  NotFoundError,
  originalChanged,
  serializeError,
} from "@openinary/core";

export interface DeleteAssetResult {
  success: boolean;
  originalFileDeleted: boolean;
  jobsDeleted: number;
  localCacheFilesDeleted: number;
  cloudCacheFilesDeleted: number;
  errors: string[];
}

const reason = (error: unknown) => (error instanceof Error ? error.message : "Unknown error");

/**
 * Deletes an original (file or folder) with its derivatives and video jobs.
 * @throws NotFoundError when there is nothing at `filePath`
 */
export async function deleteAssetCompletely(
  filePath: string,
  storage: CloudStorage | null,
  jobStore: VideoJobStore,
  paths: EnginePaths,
): Promise<DeleteAssetResult> {
  // filePath reaches here through pathBelowMount, which refuses "." and ".." segments (cleanStorageKey).
  // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal
  const localPath = path.join(paths.public, filePath);
  const exists = storage ? await storage.existsOriginal(filePath) : fs.existsSync(localPath);

  if (!exists) {
    if (!(storage && (await storage.folderExists(filePath)))) {
      throw new NotFoundError("File not found");
    }
    const deleted = await storage.deleteFolder(filePath);
    logger.info({ filePath, deleted }, "Deleted cloud folder");
    await originalChanged(storage, paths.cache, filePath);
    return {
      success: true,
      originalFileDeleted: true,
      jobsDeleted: 0,
      localCacheFilesDeleted: 0,
      cloudCacheFilesDeleted: 0,
      errors: [],
    };
  }

  const errors: string[] = [];
  let originalFileDeleted = false;
  try {
    if (storage) {
      await storage.deleteOriginal(filePath);
    } else {
      if (fs.statSync(localPath).isDirectory()) {
        for (const entry of fs.readdirSync(localPath)) {
          // entry is a directory listing name under a checked path, never "..".
          // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal
          await deleteAssetCompletely(path.join(filePath, entry), storage, jobStore, paths);
        }
      }
      fs.rmSync(localPath, { force: false, recursive: true });
    }
    originalFileDeleted = true;
  } catch (error) {
    errors.push(`Failed to delete from ${storage ? "cloud" : "local"} storage: ${reason(error)}`);
    logger.error({ error: serializeError(error), filePath }, "Failed to delete original");
  }

  const cleanup = await originalChanged(storage, paths.cache, filePath, {
    jobs: jobStore,
    derivatives: true,
  });
  errors.push(...cleanup.errors);

  const result: DeleteAssetResult = {
    success: originalFileDeleted && errors.length === 0,
    originalFileDeleted,
    jobsDeleted: cleanup.jobsDeleted,
    localCacheFilesDeleted: cleanup.localCacheFilesDeleted,
    cloudCacheFilesDeleted: cleanup.cloudCacheFilesDeleted,
    errors,
  };
  logger.info({ filePath, ...result, errors: errors.length }, "Completed asset deletion");
  return result;
}
