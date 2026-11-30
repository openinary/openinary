// POST /upload/sign, on both products: one wire contract with
// @openinary/file-uploader's signUpload().
import { cleanStorageKey } from "./storage-layout";

export const UPLOAD_SIGN_DEFAULT_EXPIRES_IN = 300;
export const UPLOAD_SIGN_MAX_EXPIRES_IN = 3600;

/** When a signature asked for `rawExpiresIn` seconds expires, in whole Unix seconds. */
export function uploadSignExpires(rawExpiresIn: unknown, now = Date.now()): number {
  const requested =
    typeof rawExpiresIn === "number" && Number.isFinite(rawExpiresIn)
      ? rawExpiresIn
      : UPLOAD_SIGN_DEFAULT_EXPIRES_IN;
  const expiresIn = Math.min(Math.max(Math.floor(requested), 1), UPLOAD_SIGN_MAX_EXPIRES_IN);
  return Math.floor(now / 1000) + expiresIn;
}

/** A folder a signature may be minted for: no "." or ".." segment. */
export const isSignableFolder = (folder: string): boolean => cleanStorageKey(folder) !== null;
