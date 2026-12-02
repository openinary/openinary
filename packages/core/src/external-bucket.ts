// What a customer's own S3-compatible bucket connection may be, for the Cloud
// and for self-hosted alike. No SDK, filesystem or environment access, so the
// Cloud Worker imports it too.

export const STORAGE_PROVIDERS = [
  "aws",
  "r2",
  "b2",
  "hetzner",
  "digitalocean",
  "wasabi",
  "gcs",
  "scaleway",
  "ovh",
  "akamai",
  "vultr",
  "filebase",
  "other",
] as const;

export type StorageProvider = (typeof STORAGE_PROVIDERS)[number];

export type BucketConnection = {
  name: string;
  provider: StorageProvider;
  /** Null for AWS: the SDK's regional endpoint. */
  endpoint: string | null;
  region: string;
  bucketName: string;
  prefix: string;
  accessKeyId: string;
  secretAccessKey: string;
};

/**
 * "public-https": the Cloud connects with customer input from our own
 * infrastructure, so the endpoint must not reach anything of ours.
 * "any-http": self-hosted users point at their own MinIO, often on http
 * inside their network.
 */
export type EndpointPolicy = "public-https" | "any-http";

const INTERNAL_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".intranet",
  ".lan",
  ".home",
  ".corp",
  ".private",
  ".arpa",
];

/** The endpoint normalised, or why it is refused. */
export function checkEndpoint(
  raw: string,
  policy: EndpointPolicy,
): { endpoint: string } | { error: string } {
  let url: URL | null = null;
  try {
    url = new URL(raw.trim());
  } catch {}

  if (policy === "any-http") {
    if (
      !url ||
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return { error: "The endpoint must be an http(s) URL" };
    }
    return { endpoint: url.toString().replace(/\/$/, "") };
  }

  if (!url) return { error: "The endpoint must be a URL" };
  if (url.protocol !== "https:") return { error: "The endpoint must use https" };
  if (
    url.username ||
    url.password ||
    (url.pathname !== "/" && url.pathname !== "") ||
    url.search ||
    url.hash
  ) {
    return { error: "The endpoint is a host only, like https://s3.example.com" };
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const isIp = /^[\d.]+$/.test(host) || host.startsWith("[");
  if (
    isIp ||
    !host.includes(".") ||
    host === "localhost" ||
    INTERNAL_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    return { error: "The endpoint must be a public host name" };
  }
  return { endpoint: url.origin };
}

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** The connection in a request body, or why it is not valid. */
export function parseBucketConnection(
  body: Record<string, unknown>,
  policy: EndpointPolicy,
): BucketConnection | { error: string } {
  const name = str(body.name).slice(0, 60);
  const provider = str(body.provider) as StorageProvider;
  const region = str(body.region) || "auto";
  const bucketName = str(body.bucketName);
  const prefix = str(body.prefix).replace(/^\/+|\/+$/g, "");
  const accessKeyId = str(body.accessKeyId);
  // Not trimmed: a secret is used exactly as given, but whitespace-only is empty.
  const secretAccessKey = typeof body.secretAccessKey === "string" ? body.secretAccessKey : "";
  const endpointRaw = str(body.endpoint);

  if (!name) return { error: "Give the bucket a name" };
  if (!STORAGE_PROVIDERS.includes(provider)) return { error: "Unknown provider" };
  if (!/^[a-z0-9-]{1,64}$/.test(region)) return { error: "Invalid region" };
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,62}$/.test(bucketName)) {
    return { error: "Invalid bucket name" };
  }
  if (!/^[A-Za-z0-9._\-/]{0,200}$/.test(prefix) || prefix.split("/").includes("..")) {
    return { error: "Invalid folder" };
  }
  if (!/^[\x21-\x7e]{1,256}$/.test(accessKeyId)) return { error: "Invalid access key" };
  if (!secretAccessKey.trim() || secretAccessKey.length > 256) {
    return { error: "Invalid secret key" };
  }
  let endpoint: string | null = null;
  if (endpointRaw) {
    const checked = checkEndpoint(endpointRaw, policy);
    if ("error" in checked) return checked;
    endpoint = checked.endpoint;
  } else if (provider !== "aws") {
    return { error: "This provider needs an endpoint" };
  }

  return { name, provider, endpoint, region, bucketName, prefix, accessKeyId, secretAccessKey };
}
