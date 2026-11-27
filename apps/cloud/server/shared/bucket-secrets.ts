// Secret keys of external buckets, encrypted at rest with AES-256-GCM through
// WebCrypto, so the Worker (which seals them) and the container (which opens
// them to read originals) share one implementation.
//
// The key is BUCKET_SECRETS_KEY: 32 random bytes, base64, a Worker secret and
// a container env var, never in Postgres, so a database dump alone reveals no
// customer credential. Generate one with `openssl rand -base64 32`.
//
// Format: "v1.<iv>.<ciphertext+tag>", base64url. The version names the key:
// rotating means adding BUCKET_SECRETS_KEY_V2, writing "v2." values and
// re-sealing old rows, then dropping v1. The bucket id is bound in as
// additional data, so a value copied onto another bucket's row won't open.

const VERSION = "v1";
const keys = new Map<string, Promise<CryptoKey>>();

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromB64url = (value: string) =>
  Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

function keyFor(rawKey: string): Promise<CryptoKey> {
  let key = keys.get(rawKey);
  if (!key) {
    const bytes = Uint8Array.from(atob(rawKey), (c) => c.charCodeAt(0));
    if (bytes.length !== 32) throw new Error("BUCKET_SECRETS_KEY must be 32 bytes, base64");
    key = crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
    keys.set(rawKey, key);
  }
  return key;
}

function requireKey(rawKey: string | undefined): string {
  if (!rawKey) throw new Error("BUCKET_SECRETS_KEY is not set");
  return rawKey;
}

export async function sealSecret(
  plaintext: string,
  bucketId: string,
  rawKey: string | undefined,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(bucketId), tagLength: 128 },
    await keyFor(requireKey(rawKey)),
    new TextEncoder().encode(plaintext),
  );
  return [VERSION, b64url(iv), b64url(new Uint8Array(data))].join(".");
}

/** Throws when the value was tampered with, moved to another bucket, or the key is wrong. */
export async function openSecret(
  sealed: string,
  bucketId: string,
  rawKey: string | undefined,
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
    await keyFor(requireKey(rawKey)),
    fromB64url(data),
  );
  return new TextDecoder().decode(plain);
}
