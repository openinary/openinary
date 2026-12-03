// What a caller can do to one bucket's files, independent of the transport:
// the /storage and /upload routes answer HTTP with these, the MCP tools answer
// an agent. Each returns its value or the refusal (status and message), and
// each transport words that refusal its own way.

import { posix as path } from "node:path";
import {
  cleanStorageKey,
  isSignableFolder,
  normalizeLevelPath,
  stripUrlHostile,
  uploadSignExpires,
} from "@openinary/core/url";
import { copyFile, deleteFile, deleteFolder, moveAsset, uniquePath } from "./assets.js";
import * as r2 from "./r2-storage.js";
import { signUploadToken } from "./upload-token.js";

/** One bucket, as the request (or the agent) acting on it sees it. */
import type { EventAction } from "./lib/events.js";

export type MediaTenant = {
  accountId: string;
  bucketId: string;
  tenantRoot: string;
  media: () => Promise<R2Bucket>;
  /** Meters a change in stored originals (a no-op for an external bucket). */
  meterStorage: (bytes: number) => void;
  /** Runs a promise past the response (ctx.waitUntil). */
  defer: (promise: Promise<unknown>) => void;
  /** Writes the activity feed's line for a change that succeeded (lib/events.ts). */
  event?: (action: EventAction, target: string) => void;
};

export type Refusal = { refused: { status: 400 | 404 | 409; message: string } };
export type Outcome<T> = T | Refusal;

const refuse = (status: 400 | 404 | 409, message: string): Refusal => ({
  refused: { status, message },
});

export const isRefusal = (value: unknown): value is Refusal =>
  typeof value === "object" && value !== null && "refused" in value;

/** A file path named by the client, as a storage key: the rule self-hosted applies too. */
export function storageKey(raw: string): Outcome<string> {
  const key = cleanStorageKey(raw);
  if (key === null) return refuse(400, "Invalid path");
  return key || refuse(400, "File path is required");
}

/**
 * A folder named by the client, as it is stored: URL-hostile characters
 * stripped, no leading or trailing slash, NFC. macOS hands the browser
 * NFD-decomposed accented names (e.g. dropped from Finder), while every reader
 * of the path (dashboard listing, CDN URLs typed or pasted in a browser) works
 * in NFC: storing the raw NFD form means the R2 key never matches what a
 * later request looks up. Null for a folder the read side would refuse
 * (a "." or ".." segment), so nothing is ever written where it can't be read.
 */
export function normalizeFolder(raw: unknown): string | null {
  return typeof raw === "string"
    ? cleanStorageKey(stripUrlHostile(raw.trim()).normalize("NFC"))
    : "";
}

/** One directory level ("" for the root). */
export async function listFiles(t: MediaTenant, rawPath: string) {
  const levelPath = normalizeLevelPath(rawPath);
  if (levelPath === null) return refuse(400, "Invalid path");
  return r2.listLevel(await t.media(), t.tenantRoot, levelPath);
}

export async function fileMetadata(t: MediaTenant, rawPath: string) {
  const filePath = storageKey(rawPath);
  if (isRefusal(filePath)) return filePath;
  const metadata = await r2.getOriginalMetadata(await t.media(), t.tenantRoot, filePath);
  return metadata ?? refuse(404, "File not found");
}

/** A file (with everything derived from it) or a whole folder, recursively. */
export async function deletePath(t: MediaTenant, rawPath: string) {
  const filePath = storageKey(rawPath);
  if (isRefusal(filePath)) return filePath;
  const bucket = await t.media();
  // File first: null means no such object, which is the only case where the
  // path might name a folder instead.
  const deleted = await deleteFile(bucket, t.tenantRoot, filePath);
  if (deleted) {
    t.meterStorage(-deleted.bytes);
    t.event?.("delete", filePath);
    return {
      success: true,
      message: "Asset deleted successfully",
      details: {
        jobsDeleted: deleted.jobsDeleted,
        cloudCacheFilesDeleted: deleted.cloudCacheFilesDeleted,
        localCacheFilesDeleted: 0,
      },
    };
  }
  if (!(await r2.folderExists(bucket, t.tenantRoot, filePath)))
    return refuse(404, "File not found");
  t.meterStorage(-(await deleteFolder(bucket, t.tenantRoot, filePath, t.defer)));
  t.event?.("delete", filePath);
  // Same shape as self-hosted's folder delete, which reports no counters.
  return {
    success: true,
    message: "Asset deleted successfully",
    details: { jobsDeleted: 0, localCacheFilesDeleted: 0, cloudCacheFilesDeleted: 0 },
  };
}

/** Rename in place, in the same folder. */
export async function renamePath(t: MediaTenant, rawPath: string, rawName: unknown) {
  const filePath = storageKey(rawPath);
  if (isRefusal(filePath)) return filePath;
  const newName =
    typeof rawName === "string" ? stripUrlHostile(rawName.trim()).normalize("NFC") : "";
  if (!newName || newName === "." || newName === ".." || newName.includes("/") || newName.includes("\\"))
    return refuse(400, "A valid name is required");
  const dir = path.dirname(filePath);
  const newPath = dir === "." ? newName : `${dir}/${newName}`;
  const bucket = await t.media();
  const isFile = await r2.existsOriginal(bucket, t.tenantRoot, filePath);
  const isFolder = !isFile && (await r2.folderExists(bucket, t.tenantRoot, filePath));
  if (!isFile && !isFolder) return refuse(404, "File or folder not found");
  if (newPath !== filePath) {
    const taken =
      (await r2.existsOriginal(bucket, t.tenantRoot, newPath)) ||
      (await r2.folderExists(bucket, t.tenantRoot, newPath));
    if (taken) return refuse(409, "A file or folder with that name already exists");
  }
  await moveAsset(bucket, t.tenantRoot, filePath, newPath, { folder: isFolder }, t.defer);
  t.event?.("rename", newPath);
  return { success: true, path: newPath };
}

/** "{name} copy.{ext}" next to the original. Files only. */
export async function copyPath(t: MediaTenant, rawPath: string) {
  const filePath = storageKey(rawPath);
  if (isRefusal(filePath)) return filePath;
  const bucket = await t.media();
  if (!(await r2.existsOriginal(bucket, t.tenantRoot, filePath)))
    return refuse(404, "File not found");
  const dir = path.dirname(filePath);
  const copied = await copyFile(bucket, t.tenantRoot, filePath, dir === "." ? "" : dir);
  t.meterStorage(copied.bytes);
  t.event?.("copy", copied.path);
  return { success: true, path: copied.path };
}

/** A file or a whole folder into another folder ("" or absent: the root). */
export async function movePath(t: MediaTenant, rawPath: string, destination: unknown) {
  const filePath = storageKey(rawPath);
  if (isRefusal(filePath)) return filePath;
  const bucket = await t.media();
  const isFile = await r2.existsOriginal(bucket, t.tenantRoot, filePath);
  const isFolder = !isFile && (await r2.folderExists(bucket, t.tenantRoot, filePath));
  if (!isFile && !isFolder) return refuse(404, "File not found");
  const dir = path.dirname(filePath);
  const targetDir = normalizeFolder(destination);
  if (targetDir === null) return refuse(400, "Invalid folder");
  if (targetDir === (dir === "." ? "" : dir))
    return refuse(400, "File is already in that folder");
  // Stripped even though it comes from a key that already exists: a move
  // heals a hostile name instead of carrying the breakage across, which only
  // ever renames a file that was unreachable anyway.
  const baseName = stripUrlHostile(path.basename(filePath));
  const candidate = targetDir ? `${targetDir}/${baseName}` : baseName;
  const newPath = isFolder ? candidate : await uniquePath(bucket, t.tenantRoot, candidate);
  await moveAsset(bucket, t.tenantRoot, filePath, newPath, { folder: isFolder }, t.defer);
  t.event?.("move", newPath);
  return { success: true, path: newPath };
}

export async function createFolder(t: MediaTenant, rawFolder: unknown) {
  const folderPath = normalizeFolder(rawFolder);
  if (folderPath === null) return refuse(400, "Invalid folder");
  if (!folderPath) return refuse(400, "Folder name is required");
  await r2.createFolder(await t.media(), t.tenantRoot, folderPath);
  t.event?.("folder.create", folderPath);
  return { success: true, folder: folderPath };
}

/**
 * A presigned upload token for @openinary/file-uploader. `success` isn't
 * decoration: signUpload() treats a 200 without it as a failure and throws.
 */
export function signUpload(t: MediaTenant, rawFolder: unknown, rawExpiresIn: unknown) {
  const folder = normalizeFolder(rawFolder);
  if (folder === null || !isSignableFolder(folder)) return refuse(400, "Invalid folder");
  const expires = uploadSignExpires(rawExpiresIn);
  const signature = signUploadToken({
    userId: t.accountId,
    bucketId: t.bucketId,
    folder,
    expires,
  });
  return { success: true, signature, expires, folder };
}
