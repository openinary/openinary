import "dotenv/config";
import { serve } from "@hono/node-server";
import app from "./index";
import { claimSetup, getDatabase, hasAdmin, syncApiKeyRateLimits } from "shared";
import { getAuth } from "shared/auth";
import { randomUUID } from "crypto";
import { clearAllCache, logger, serializeError } from "@openinary/core";
import { getSharedStorage } from "./config/storage";
import {
  enginePaths,
  onEveryJobCompleted,
  startBucketQueues,
  stopBucketQueues,
} from "./config/buckets";
import { initTelemetry } from "./utils/telemetry";
import { initOtel, recordVideoTranscode, shutdownOtel } from "./utils/otel";
import { startLogExport, stopLogExport } from "./config/log-destinations";
import { deploymentMode } from "./config/mode";
import { onboardingSince } from "./routes/onboarding";

// A promise rejected with nobody listening is a bug (a missing await or
// .catch). Node exits on one by default, as it did before this handler; this
// keeps that (state after an unknown failure can't be trusted, and the
// supervisor restarts us) but logs it through the structured logger first,
// with the stack, instead of Node's bare dump.
process.on("unhandledRejection", (reason: unknown) => {
  logger.fatal(
    { error: serializeError(reason) },
    "Unhandled promise rejection, exiting",
  );
  process.exit(1);
});

// In cloud mode the bucket is the cache: local files from a previous run go.
if (getSharedStorage()) await clearAllCache(enginePaths.cache);

// The default bucket's queue and every dashboard bucket's, so pending jobs
// resume. Not awaited, so the server (and its healthcheck) comes up while
// Postgres is still being reached. It rejects when the database can't be
// opened (a failed orphan-reset query alone is logged and the worker starts
// anyway). Without a database there is nothing to run: exit, and let the
// supervisor restart us, as a failed open at import did before.
startBucketQueues().catch((error: unknown) => {
  logger.error(
    { error: error instanceof Error ? error.message : String(error) },
    "Could not start the video job queues",
  );
  process.exit(1);
});

// Opt-in OpenTelemetry export (OTEL_EXPORTER_OTLP_ENDPOINT), then the log
// destinations connected from the dashboard; both no-ops when nothing is set.
await initOtel();
await startLogExport();
onEveryJobCompleted(recordVideoTranscode);

/**
 * First boot only: creates the admin from OPENINARY_ADMIN_* and, in API mode
 * or when asked, an initial API key printed once to the log (the CLI reads it
 * back from the "API Key: " line).
 */
/**
 * Moves existing API keys onto API_KEY_RATE_LIMIT_* (see syncApiKeyRateLimits).
 * A failure is logged and keys keep their current limit.
 */
async function applyApiKeyRateLimit() {
  try {
    const moved = await syncApiKeyRateLimits(await getDatabase());
    if (moved > 0) logger.info({ keys: moved }, "API key rate limit applied to existing keys");
  } catch (error) {
    logger.error({ error: serializeError(error) }, "Could not apply the API key rate limit to existing keys");
  }
}

async function initializeAuth() {
  try {
    const mode = deploymentMode();
    const modeLabel = mode === "api" ? "API STANDALONE mode" : "FULLSTACK mode";
    // Fails fast on a missing or changed BETTER_AUTH_SECRET.
    const auth = await getAuth();
    await applyApiKeyRateLimit();
    // Before any account can be created here, so a first admin created from
    // OPENINARY_ADMIN_* doesn't predate the questionnaire.
    await onboardingSince();
    if (await hasAdmin()) return logger.info(`Database initialized (${modeLabel})`);

    const accName = process.env.OPENINARY_ADMIN_NAME?.trim();
    const accEmail = process.env.OPENINARY_ADMIN_EMAIL?.trim();
    const accPassword = process.env.OPENINARY_ADMIN_PASSWORD;
    const generateApiKey =
      process.env.OPENINARY_GENERATE_API_KEY?.trim() === "true";

    if (mode === "fullstack" && !generateApiKey && !accEmail && !accPassword)
      return logger.info(
        "No users found. Please visit /setup to create your first admin account.",
      );

    if ((!accEmail && accPassword) || (accEmail && !accPassword))
      throw new Error(
        "You have to configure both admin email and password or none.",
      );

    if (mode === "fullstack" && generateApiKey && !accEmail)
      throw new Error(
        "In fullstack mode you have to also configure admin credentials for generating an API key on initialization.",
      );

    // /setup may be running in the dashboard at the same moment.
    if (!(await claimSetup()))
      return logger.info(`Setup is already in progress or completed (${modeLabel})`);

    logger.info("Creating admin user...");

    // API mode needs a user to own the key even without configured credentials.
    const signUpResult = await auth.api.signUpEmail({
      body: {
        email: accEmail || "system@openinary.local",
        password: accPassword || randomUUID() + randomUUID(),
        name: accName || "Admin",
      },
    });

    if (!signUpResult) throw new Error("Creating initial user failed.");

    logger.info("Initial user created successfully!");

    if (!generateApiKey && mode === "fullstack")
      return logger.info(`Database initialized (${modeLabel})`);

    const apiKeyResult = await auth.api.createApiKey({
      body: {
        name: "Initial API Key",
        userId: signUpResult.user.id,
        expiresIn: 365 * 24 * 60 * 60,
      },
    });

    if (!apiKeyResult || !("key" in apiKeyResult)) {
      // Removed so the next boot can try again with the same credentials.
      const { numDeletedRows } = await (await getDatabase())
        .deleteFrom("user")
        .where("id", "=", signUpResult.user.id)
        .executeTakeFirst();

      if (Number(numDeletedRows) === 0)
        throw new Error(
          "Initial API Key could not be generated. Deleting user for cleanup failed.",
        );

      throw new Error(
        "Initial API Key could not be generated. User was removed again.",
      );
    }

    logger.info(
      { apiKeyId: apiKeyResult.id },
      "┌─────────────────────────────────────────────────────────────────┐\n│                  Initial API Key Generated                      │\n├─────────────────────────────────────────────────────────────────┤\n│                                                                 │\n│  API Key: " +
        apiKeyResult.key +
        "                                   │\n│                                                                 │\n│  Save this key now! It will not be shown again.                 │\n│                                                                 │\n└─────────────────────────────────────────────────────────────────┘",
    );
    logger.info(`Database initialized (${modeLabel})`);
  } catch (error: any) {
    logger.error(error?.message || "Database setup failed.");
    process.exit(1);
  }
}

const port = Number(process.env.PORT) || 3000;

serve({
  fetch: app.fetch,
  port,
});

logger.info({ port }, "Server running");

// Not awaited, so the healthcheck answers while these run.
void initTelemetry();
void initializeAuth();

// Flushes buffered metrics and delivery logs first, within a few seconds.
// Running video jobs go back to pending so the next start (or another node)
// picks them up instead of waiting out the orphan reset.
function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down gracefully...`);
  void stopBucketQueues()
    .catch((error: unknown) => {
      logger.error({ error: serializeError(error) }, "Failed to release running video jobs");
    })
    .then(() => {
      stopLogExport();
      return shutdownOtel();
    })
    .finally(() => process.exit(0));
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
