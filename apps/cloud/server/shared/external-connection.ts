import { openSecret } from "./bucket-secrets.js";

// An external bucket's connection as it travels between the database, the
// BUCKET_OWNERS KV, the Worker and the container: everything needed to reach
// the customer's bucket, the secret key always sealed (bucket-secrets.ts).

export type SealedConnection = {
  bucketId: string;
  /** Origin only, AWS's regional one filled in. */
  endpoint: string;
  region: string;
  bucketName: string;
  /** "" for the bucket root, else "folder/". */
  prefix: string;
  accessKeyId: string;
  secretEnc: string;
};

/** The same, opened: what an S3 client is built from. */
export type ExternalConnection = Omit<SealedConnection, "bucketId" | "secretEnc"> & {
  secretAccessKey: string;
};

/**
 * Sent by the Worker with every transform of an external bucket's file, so
 * the container needs no lookup of its own. The Worker always sets or removes
 * it (cdn/serve.ts); the container is only reachable through the Worker.
 */
export const CONNECTION_HEADER = "x-openinary-bucket-connection";

/** "folder" -> "folder/", "" -> "" (the bucket root). */
export const normalizePrefix = (prefix: string | null | undefined) =>
  prefix ? `${prefix.replace(/^\/+|\/+$/g, "")}/` : "";

/** AWS has no endpoint stored (the SDK default): its regional one. */
export const endpointOf = (row: { endpoint: string | null; region: string | null }) =>
  row.endpoint ?? `https://s3.${row.region ?? "us-east-1"}.amazonaws.com`;

export async function openConnection(
  sealed: SealedConnection,
  secret: string | undefined,
): Promise<ExternalConnection> {
  const { bucketId, secretEnc, ...rest } = sealed;
  return { ...rest, secretAccessKey: await openSecret(secretEnc, bucketId, secret) };
}

/** Null unless the value is a well-formed sealed connection. */
export function parseSealedConnection(raw: string | null | undefined): SealedConnection | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<SealedConnection>;
    const fields = ["bucketId", "endpoint", "region", "bucketName", "prefix", "accessKeyId", "secretEnc"] as const;
    return fields.every((f) => typeof value[f] === "string") ? (value as SealedConnection) : null;
  } catch {
    return null;
  }
}
