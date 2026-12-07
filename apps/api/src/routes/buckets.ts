import { Hono } from "hono";
import { logger } from "@openinary/core";
import { actorOf, recordEvent } from "../utils/events";
import type { AuthVariables } from "../middleware/auth";
import { apiKeyAuth, requirePermission } from "../middleware/auth";
import {
  createBucket,
  deleteBucket,
  envBucketConfigured,
  listBuckets,
  setDefaultBucket,
  updateBucket,
  type BucketInput,
} from "../config/buckets";
import { parseBucketConnection } from "@openinary/core/external-bucket";
import {
  createEnvironment,
  deleteEnvironment,
  ENVIRONMENT_COLORS,
  type EnvironmentColor,
  environmentAssignments,
  forgetBucketEnvironment,
  listEnvironments,
  setBucketEnvironment,
  updateEnvironment,
} from "../config/bucket-environments";

/**
 * The buckets this instance serves. Anyone signed in may list them (to pick
 * one); connecting, changing and disconnecting one is settings:manage. The
 * secret key goes in and never comes back out.
 */
const buckets = new Hono<AuthVariables>();

buckets.use("*", apiKeyAuth);
buckets.get("/", requirePermission("media:read"));
buckets.get("/environments", requirePermission("media:read"));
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
  // Self-hosted endpoints may be plain http: a MinIO inside the user's network.
  const connection = parseBucketConnection(body, "any-http");
  if ("error" in connection) return connection;
  const publicUrlRaw = str(body.publicUrl);
  const publicUrl = publicUrlRaw ? httpUrl(publicUrlRaw) : null;
  if (publicUrlRaw && !publicUrl) return { error: "The public URL must be an http(s) URL" };
  return { ...connection, publicUrl };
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

buckets.get("/", async (c) => {
  const [list, assigned] = await Promise.all([listBuckets(), environmentAssignments()]);
  return c.json({
    buckets: list.map((b) => ({ ...b, environmentId: assigned[b.id] ?? null })),
    // The root bucket when it is this server's disk (no row, no STORAGE_*).
    diskEnvironmentId: assigned.disk ?? null,
  });
});

// Environments: labels only, see config/bucket-environments.ts.
const envName = (value: unknown) => str(value).slice(0, 24);
const envColor = (value: unknown): EnvironmentColor | undefined =>
  ENVIRONMENT_COLORS.includes(value as EnvironmentColor) ? (value as EnvironmentColor) : undefined;

// `assigned`: bucket id ("disk" / "env" for the root one) -> environment id.
buckets.get("/environments", async (c) => {
  const [environments, assigned] = await Promise.all([listEnvironments(), environmentAssignments()]);
  return c.json({ environments, assigned });
});

buckets.post("/environments", async (c) => {
  const body = await readBody(c);
  const name = envName(body.name);
  const color = envColor(body.color) ?? "blue";
  if (!name) return c.json({ error: "Give the environment a name" }, 400);
  const environment = await createEnvironment(name, color);
  if (!environment) return c.json({ error: "Too many environments" }, 409);
  return c.json({ environment }, 201);
});

buckets.patch("/environments/:envId", async (c) => {
  const body = await readBody(c);
  const name = body.name === undefined ? undefined : envName(body.name);
  if (name === "") return c.json({ error: "Give the environment a name" }, 400);
  const ok = await updateEnvironment(c.req.param("envId"), { name, color: envColor(body.color) });
  return ok ? c.json({ ok: true }) : c.json({ error: "Environment not found" }, 404);
});

buckets.delete("/environments/:envId", async (c) =>
  (await deleteEnvironment(c.req.param("envId")))
    ? c.json({ ok: true })
    : c.json({ error: "Environment not found" }, 404),
);

/** { environmentId: string | null }. `id` is a bucket's, or "disk" / "env" for the root one. */
buckets.post("/:id/environment", async (c) => {
  const id = c.req.param("id");
  const known = id === "disk" || id === "env" || (await listBuckets()).some((b) => b.id === id);
  if (!known) return c.json({ error: "Bucket not found" }, 404);
  const body = await readBody(c);
  const environmentId = typeof body.environmentId === "string" ? body.environmentId : null;
  if (!(await setBucketEnvironment(id, environmentId))) return c.json({ error: "Environment not found" }, 404);
  return c.json({ ok: true });
});

buckets.post("/", async (c) => {
  const input = parseInput(await readBody(c));
  if ("error" in input) return c.json({ error: input.error }, 400);
  try {
    const bucket = await createBucket(input);
    logger.info({ event: "bucket.connected", bucketId: bucket.id, userId: c.get("user")?.id }, "[Audit]");
    void recordEvent({ actor: actorOf(c), action: "bucket.connect", target: bucket.name });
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
  const goneName = (await listBuckets()).find((b) => b.id === c.req.param("id"))?.name ?? "";
  if (!(await deleteBucket(c.req.param("id")))) return c.json({ error: "Bucket not found" }, 404);
  await forgetBucketEnvironment(c.req.param("id"));
  logger.info({ event: "bucket.disconnected", bucketId: c.req.param("id"), userId: c.get("user")?.id }, "[Audit]");
  void recordEvent({ actor: actorOf(c), action: "bucket.disconnect", target: goneName });
  return c.json({ ok: true });
});

export default buckets;
