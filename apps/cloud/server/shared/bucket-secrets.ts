// Secret keys of external buckets, encrypted at rest with AES-256-GCM through
// WebCrypto, so the Worker (which seals them) and the container (which opens
// them to read originals) share one implementation.
//
// The AES key is derived (HKDF-SHA256) from BETTER_AUTH_SECRET, which both
// already hold and which never sits in Postgres or KV: a database or KV dump
// alone reveals no customer credential, and there is no extra secret to
// provision. Rotating BETTER_AUTH_SECRET (which also signs every session out)
// means external buckets' keys have to be entered again.
//
// Format: "v1.<iv>.<ciphertext+tag>", base64url. The version names the
// derivation, so a later rotation can open old values while sealing new ones.
// The bucket id is bound in as additional data, so a value copied onto
// another bucket won't open.

const VERSION = "v1";
// Keys only once derived, never the pending promise: on Workers a promise
// belongs to the request that created it, and one shared by a request that
// was cancelled mid-derivation never settled for the others.
const keys = new Map<string, CryptoKey>();

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromB64url = (value: string) =>
  Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function keyFor(secret: string | undefined): Promise<CryptoKey> {
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  const cached = keys.get(secret);
  if (cached) return cached;
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: encoder.encode("openinary"),
      info: encoder.encode("bucket-credentials-v1"),
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  keys.set(secret, key);
  return key;
}

export async function sealSecret(
  plaintext: string,
  bucketId: string,
  secret: string | undefined,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(bucketId), tagLength: 128 },
    await keyFor(secret),
    new TextEncoder().encode(plaintext),
  );
  return [VERSION, b64url(iv), b64url(new Uint8Array(data))].join(".");
}

/** Throws when the value was tampered with, moved to another bucket, or the secret changed. */
export async function openSecret(
  sealed: string,
  bucketId: string,
  secret: string | undefined,
): Promise<string> {
  const [version, iv, data] = sealed.split(".");
  if (version !== VERSION || !iv || !data) throw new Error("Unreadable bucket secret");
  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromB64url(iv),
      additionalData: new TextEncoder().encode(bucketId),
      tagLength: 128,
    },
    await keyFor(secret),
    fromB64url(data),
  );
  return new TextDecoder().decode(plain);
}
