import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { requireSecret } from "shared/auth";

// Secret keys of buckets connected from the dashboard, encrypted at rest with
// AES-256-GCM. The key is derived from BETTER_AUTH_SECRET (HKDF), which the
// server already refuses to start without, and which never sits in the
// database: a stolen auth.db alone reveals no bucket credentials. The bucket
// id is bound in as additional data, so a ciphertext copied onto another row
// does not decrypt.
//
// Format: "v1.<iv>.<tag>.<ciphertext>", base64url. The version names the key
// derivation, so a later rotation can decrypt old rows while writing new ones.

const VERSION = "v1";
let cachedKey: Buffer | undefined;

function key(): Buffer {
  cachedKey ??= Buffer.from(
    hkdfSync("sha256", requireSecret(), "openinary", "bucket-credentials-v1", 32),
  );
  return cachedKey;
}

export function encryptSecret(plaintext: string, bucketId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(bucketId));
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), data]
    .map((part) => (typeof part === "string" ? part : part.toString("base64url")))
    .join(".");
}

/** Throws when the value was tampered with, moved to another bucket, or the auth secret changed. */
export function decryptSecret(sealed: string, bucketId: string): string {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || data === undefined) {
    throw new Error("Unreadable bucket secret");
  }
  // A pinned tag length: a truncated tag would otherwise be accepted.
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"), {
    authTagLength: 16,
  });
  decipher.setAAD(Buffer.from(bucketId));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
