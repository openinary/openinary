import { Hono } from "hono";
import { logger } from "@openinary/core";
import type { AuthVariables } from "../middleware/auth";
import { apiKeyAuth, requirePermission } from "../middleware/auth";
import {
  createBucket,
  deleteBucket,
  envBucketConfigured,
  listBuckets,
  PROVIDERS,
  setDefaultBucket,
  updateBucket,
  type BucketInput,
  type Provider,
} from "../config/buckets";

/**
 * The buckets this instance serves. Anyone signed in may list them (to pick
 * one); connecting, changing and disconnecting one is settings:manage. The
 * secret key goes in and never comes back out.
 */
const buckets = new Hono<AuthVariables>();

buckets.use("*", apiKeyAuth);
buckets.get("/", requirePermission("media:read"));
buckets.on(["POST", "PATCH", "DELETE"], "*", requirePermission("settings:manage"));

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function httpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

/** The connection in a request body, or why it is not valid. */
function parseInput(body: Record<string, unknown>): BucketInput | { error: string } {
  const name = str(body.name).slice(0, 60);
  const provider = str(body.provider) as Provider;
  const region = str(body.region) || "auto";
  const bucketName = str(body.bucketName);
  const prefix = str(body.prefix).replace(/^\/+|\/+$/g, "");
  const accessKeyId = str(body.accessKeyId);
  // Not trimmed: a secret is used exactly as given, but whitespace-only is empty.
  const secretAccessKey = typeof body.secretAccessKey === "string" ? body.secretAccessKey : "";
  const endpointRaw = str(body.endpoint);
  const publicUrlRaw = str(body.publicUrl);

  if (!name) return { error: "Give the bucket a name" };
  if (!PROVIDERS.includes(provider)) return { error: "Unknown provider" };
  if (!/^[a-z0-9-]{1,64}$/.test(region)) return { error: "Invalid region" };
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,62}$/.test(bucketName)) {
    return { error: "Invalid bucket name" };
  }
  if (!/^[A-Za-z0-9._\-/]{0,200}$/.test(prefix) || prefix.split("/").some((s) => s === "..")) {
    return { error: "Invalid folder" };
  }
  if (!/^[\x21-\x7e]{1,256}$/.test(accessKeyId)) return { error: "Invalid access key" };
  if (!secretAccessKey.trim() || secretAccessKey.length > 256) {
    return { error: "Invalid secret key" };
  }
  const endpoint = endpointRaw ? httpUrl(endpointRaw) : null;
  if (endpointRaw && !endpoint) return { error: "The endpoint must be an http(s) URL" };
  if (!endpoint && provider !== "aws") return { error: "This provider needs an endpoint" };
  const publicUrl = publicUrlRaw ? httpUrl(publicUrlRaw) : null;
  if (publicUrlRaw && !publicUrl) return { error: "The public URL must be an http(s) URL" };

  return { name, provider, endpoint, region, bucketName, prefix, publicUrl, accessKeyId, secretAccessKey };
}

/** The provider's own message, which says what is wrong ("AccessDenied", "NoSuchBucket"). */
function probeFailure(error: unknown): string {
  const e = error as { name?: string; message?: string };
  const reason = [e?.name, e?.message].filter(Boolean).join(": ").slice(0, 300);
  return `Could not write to this bucket${reason ? ` (${reason})` : ""}`;
}

const readBody = async (c: { req: { json: () => Promise<unknown> } }) => {
  const body = await c.req.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
};

buckets.get("/", async (c) => c.json({ buckets: await listBuckets() }));

buckets.post("/", async (c) => {
  const input = parseInput(await readBody(c));
  if ("error" in input) return c.json({ error: input.error }, 400);
  try {
    const bucket = await createBucket(input);
    logger.info({ event: "bucket.connected", bucketId: bucket.id, userId: c.get("user")?.id }, "[Audit]");
    return c.json({ bucket }, 201);
  } catch (error) {
    return c.json({ error: probeFailure(error) }, 422);
  }
});

buckets.patch("/:id", async (c) => {
  const body = await readBody(c);
  // A new secret key means a new connection; without one only the name changes.
  const change =
    "secretAccessKey" in body ? parseInput(body) : { name: str(body.name).slice(0, 60) };
  if ("error" in change) return c.json({ error: change.error }, 400);
  if (!change.name) return c.json({ error: "Give the bucket a name" }, 400);
  try {
    const bucket = await updateBucket(c.req.param("id"), change);
    if (!bucket) return c.json({ error: "Bucket not found" }, 404);
    logger.info({ event: "bucket.updated", bucketId: bucket.id, userId: c.get("user")?.id }, "[Audit]");
    return c.json({ bucket });
  } catch (error) {
    return c.json({ error: probeFailure(error) }, 422);
  }
});

buckets.post("/:id/default", async (c) => {
  if (envBucketConfigured()) {
    return c.json({ error: "The default bucket is set by STORAGE_* in the environment" }, 409);
  }
  if (!(await setDefaultBucket(c.req.param("id")))) return c.json({ error: "Bucket not found" }, 404);
  logger.info({ event: "bucket.default", bucketId: c.req.param("id"), userId: c.get("user")?.id }, "[Audit]");
  return c.json({ ok: true });
});

buckets.delete("/:id", async (c) => {
  if (!(await deleteBucket(c.req.param("id")))) return c.json({ error: "Bucket not found" }, 404);
  logger.info({ event: "bucket.disconnected", bucketId: c.req.param("id"), userId: c.get("user")?.id }, "[Audit]");
  return c.json({ ok: true });
});

export default buckets;
