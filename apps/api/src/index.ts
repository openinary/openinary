import { Hono } from "hono";
import { cors } from "hono/cors";
import { allowedOrigins } from "shared";
import { validateApiSecret, logger, serializeError } from "@openinary/core";
import apiKeys from "./routes/api-keys";
import activity from "./routes/activity";
import onboarding from "./routes/onboarding";
import health from "./routes/health";
import buckets from "./routes/buckets";
import { apiKeyAuth, requirePermission } from "./middleware/auth";
import { publicRateLimit } from "./middleware/rate-limit";
import { bucketContext, defaultContext } from "./config/buckets";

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
    allowHeaders: ["Content-Type", "Authorization", "Cookie"],
    credentials: true,
    exposeHeaders: ["Set-Cookie"],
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

// Routes about the instance rather than one bucket's media.
const INSTANCE_ROUTE = /^\/(health|activity|onboarding|api-keys|buckets)(\/|$)/;

// Media of one bucket: /b/{id}/t/..., /b/{id}/storage, ... answered by that
// bucket's own app with the /b/{id} prefix taken off. Instance routes answer
// there too, so a dashboard browsing a bucket can put /b/{id} on its whole
// API base.
app.all("/b/:bucketId/*", (c) => {
  const bucketId = c.req.param("bucketId");
  const context = bucketContext(bucketId);
  if (!context) return c.json({ error: "Bucket not found" }, 404);
  const url = new URL(c.req.url);
  url.pathname = url.pathname.slice(`/b/${bucketId}`.length);
  const target = INSTANCE_ROUTE.test(url.pathname) ? app : context.app;
  return target.fetch(new Request(url, c.req.raw), c.env);
});

// Everything else is the default bucket's media.
app.all("*", (c) => defaultContext().app.fetch(c.req.raw, c.env));

export default app;
