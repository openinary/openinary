import { type Context, Hono } from "hono";
import { cors } from "hono/cors";
import { allowedOrigins } from "shared";
import { logger, serializeError } from "@openinary/core";
import { validateApiSecret } from "./utils/signature";
import apiKeys from "./routes/api-keys";
import activity from "./routes/activity";
import onboarding from "./routes/onboarding";
import health from "./routes/health";
import buckets from "./routes/buckets";
import invitations from "./routes/invitations";
import logDestinations from "./routes/log-destinations";
import dashboard from "./routes/dashboard";
import {
  apiKeyAuth,
  type AuthVariables,
  authenticateRequest,
  type PreAuth,
  requirePermission,
} from "./middleware/auth";
import { publicRateLimit } from "./middleware/rate-limit";
import {
  bucketContext,
  DEFAULT_BUCKET,
  defaultBucketId,
  defaultContext,
} from "./config/buckets";

// Logged, not fatal: only /authenticated and presigned uploads need the
// secret, and they answer 500 without it.
try {
  validateApiSecret(process.env.API_SECRET);
} catch (error) {
  logger.error(
    { error: serializeError(error) },
    "API_SECRET validation failed at startup",
  );
}

const app = new Hono();

// Credentials allowed for the dashboard's session cookie.
app.use(
  "/*",
  cors({
    origin: (origin) => {
      // CORS_ORIGIN: comma-separated sites embedding the file uploader.
      const allowed = [
        ...allowedOrigins(),
        ...(process.env.CORS_ORIGIN?.split(",").map((o) => o.trim()) ?? []),
      ];
      if (!origin || allowed.includes("*")) return origin || "*";
      // Empty for a disallowed origin, so the browser blocks the response.
      return allowed.includes(origin) ? origin : "";
    },
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allowHeaders: ["Content-Type", "Authorization", "x-api-key", "Cookie"],
    credentials: true,
  }),
);

// Public routes are rate limited here or in the media app; protected ones by
// Better Auth's API key plugin.
app.get("/", publicRateLimit, (c) =>
  c.text("Openinary API Server is running."),
);

app.use("/health", publicRateLimit);
app.use("/health/*", publicRateLimit);
app.route("/health", health);

const mediaRead = requirePermission("media:read");
app.use("/activity", apiKeyAuth, mediaRead);
app.use("/activity/*", apiKeyAuth, mediaRead);
app.route("/activity", activity);

// Anyone signed in saves their own answers; the route itself ignores the
// instance-wide workspace from anyone who may not manage settings.
app.use("/onboarding", apiKeyAuth);
app.use("/onboarding/*", apiKeyAuth);
app.get("/onboarding", mediaRead);
app.put("/onboarding/workspace", requirePermission("settings:manage"));
app.route("/onboarding", onboarding);

// Applies apiKeyAuth and its permission itself.
app.route("/api-keys", apiKeys);
app.route("/buckets", buckets);
app.route("/invitations", invitations);
app.route("/log-destinations", logDestinations);

// Better Auth, first-run setup and the version check the dashboard calls.
app.use("/check-setup", publicRateLimit);
app.route("/", dashboard);

// Routes about the instance rather than one bucket's media.
const INSTANCE_ROUTE = /^\/(health|activity|onboarding|api-keys|buckets|invitations|log-destinations)(\/|$)/;

// Media of one bucket: /b/{id}/t/..., /b/{id}/storage, ... answered by that
// bucket's own app with the /b/{id} prefix taken off. Instance routes answer
// there too, so a dashboard browsing a bucket can put /b/{id} on its whole
// API base.
app.all("/b/:bucketId/*", async (c) => {
  const bucketId = c.req.param("bucketId");
  const context = await bucketContext(bucketId);
  if (!context) return c.json({ error: "Bucket not found" }, 404);
  const url = new URL(c.req.url);
  url.pathname = url.pathname.slice(`/b/${bucketId}`.length);
  const scope = await keyScope(c);
  if (scope instanceof Response) return scope;
  const instance = INSTANCE_ROUTE.test(url.pathname);
  // The default bucket's keys may use its /b/{id} URLs too, when it is a
  // connected bucket (its upload responses carry that prefix).
  const allowed =
    !scope.pin ||
    scope.pin === bucketId ||
    (scope.pin === DEFAULT_BUCKET && (await defaultBucketId()) === bucketId);
  if (!instance && !allowed) {
    return c.json(
      { error: "Forbidden", message: "This API key is limited to another bucket" },
      403,
    );
  }
  return (instance ? app : context.app).fetch(new Request(url, c.req.raw), scope.env);
});

// Everything else is the default bucket's media, or the bucket of the
// request's API key: one key, one bucket.
app.all("*", async (c) => {
  const scope = await keyScope(c);
  if (scope instanceof Response) return scope;
  let target = await defaultContext();
  if (scope.pin && scope.pin !== DEFAULT_BUCKET) {
    const pinned = await bucketContext(scope.pin);
    if (!pinned) {
      return c.json(
        { error: "Not found", message: "This API key's bucket is no longer connected" },
        404,
      );
    }
    target = pinned;
  }
  return target.app.fetch(c.req.raw, scope.env);
});

/**
 * Verifies the request's API key, when it has one, to learn its bucket
 * (`pin`): every key has exactly one, and keys made before buckets could be
 * chosen belong to the default bucket, the only one there was. Hands the
 * result on in the env so the bucket's app does not verify it again
 * (middleware/auth.ts). Sessions are left to the bucket's app: they reach
 * every bucket, and most cookie-carrying requests here are public deliveries
 * that need no auth at all.
 */
async function keyScope(
  c: Context,
): Promise<Response | { pin: string | null; env: unknown }> {
  const env = c.env as { preAuth?: PreAuth } | undefined;
  if (env?.preAuth) return { pin: pinOf(env.preAuth), env };
  if (!c.req.header("Authorization") && !c.req.header("x-api-key")) return { pin: null, env };
  const authed = c as unknown as Context<AuthVariables>;
  const result = await authenticateRequest(authed);
  if (result instanceof Response) return result;
  // An invalid key: the bucket's app answers it (401 where auth is needed).
  if (!result) return { pin: null, env };
  const preAuth: PreAuth = { user: authed.get("user"), apiKey: authed.get("apiKey") };
  return { pin: pinOf(preAuth), env: { ...env, preAuth } };
}

/** An API key's bucket ("default" when it names none); null for a session. */
const pinOf = (auth: PreAuth) =>
  auth.apiKey ? (auth.apiKey.bucketId ?? DEFAULT_BUCKET) : null;

export default app;
