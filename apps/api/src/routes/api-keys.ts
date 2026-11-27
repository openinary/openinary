import { Hono, type Context } from "hono";
import { getDb } from "shared";
import { getAuth } from "shared/auth";
import { apiKeyAuth, AuthVariables, bucketIdOfKey, requirePermission } from "../middleware/auth";
import { DEFAULT_BUCKET } from "../config/buckets";
import { logger, serializeError } from "@openinary/core";

/**
 * /api-keys, documented in apps/docs/api-reference/api-keys. Better Auth's own
 * /api-key/* endpoints need a session cookie; these also accept an API key.
 */
const apiKeys = new Hono<AuthVariables>();

apiKeys.use("/*", apiKeyAuth, requirePermission("apiKeys:manage"));

const serverError = (c: Context, error: unknown, message: string) => {
  logger.error({ error: serializeError(error), path: c.req.path }, message);
  return c.json(
    {
      error: "Internal server error",
      message: error instanceof Error ? error.message : "Unknown error",
    },
    500,
  );
};

/** 404 or 403 unless `keyId` belongs to `userId`; null when it does. */
function ownershipError(c: Context, keyId: string, userId: string, action: string) {
  const key = getDb()
    .prepare("SELECT referenceId FROM apiKey WHERE id = ?")
    .get(keyId) as { referenceId: string } | undefined;
  if (!key) {
    return c.json({ error: "Not found", message: "API key not found" }, 404);
  }
  if (key.referenceId !== userId) {
    return c.json(
      {
        error: "Forbidden",
        message: `You don't have permission to ${action} this API key`,
      },
      403,
    );
  }
  return null;
}

apiKeys.post("/create", async (c) => {
  try {
    const { name, expiresIn, bucketId } = await c.req.json();
    const userId = c.get("user")!.id;

    // The bucket the key is limited to: "default", a connected bucket's id,
    // or nothing for a key that reaches every bucket.
    if (bucketId !== undefined && bucketId !== null) {
      const known =
        bucketId === DEFAULT_BUCKET ||
        (typeof bucketId === "string" &&
          getDb().prepare("SELECT 1 FROM storage_bucket WHERE id = ?").get(bucketId));
      if (!known) {
        return c.json({ error: "Bad request", message: "Unknown bucket" }, 400);
      }
    }

    const result = await getAuth().api.createApiKey({
      body: {
        name: name || "API Key",
        userId,
        expiresIn: expiresIn || 365 * 24 * 60 * 60,
        ...(bucketId ? { metadata: { bucketId } } : {}),
      },
    });

    if (result && "key" in result) {
      return c.json({
        success: true,
        apiKey: {
          id: result.id,
          key: result.key,
          name: result.name,
          start: result.start,
          createdAt: result.createdAt,
          expiresAt: result.expiresAt,
          bucketId: bucketId ?? null,
        },
        message: "API key created successfully. Save this key - it will not be shown again!",
      });
    }

    return c.json(
      {
        error: "Failed to create API key",
        message: "An error occurred while creating the API key",
      },
      500,
    );
  } catch (error) {
    return serverError(c, error, "Error creating API key");
  }
});

apiKeys.get("/list", (c) => {
  try {
    const keys = getDb()
      .prepare(
        `SELECT id, name, start, prefix, enabled, expiresAt, createdAt, updatedAt, remaining, rateLimitEnabled, metadata
         FROM apiKey
         WHERE referenceId = ?
         ORDER BY createdAt DESC`,
      )
      .all(c.get("user")!.id) as ({ metadata: string | null } & Record<string, unknown>)[];

    return c.json({
      success: true,
      // The bucket each key is limited to, null for every bucket.
      keys: keys.map(({ metadata, ...key }) => ({ ...key, bucketId: bucketIdOfKey(metadata) })),
    });
  } catch (error) {
    return serverError(c, error, "Error listing API keys");
  }
});

apiKeys.delete("/:keyId", (c) => {
  const keyId = c.req.param("keyId");
  try {
    const denied = ownershipError(c, keyId, c.get("user")!.id, "delete");
    if (denied) return denied;

    getDb().prepare("DELETE FROM apiKey WHERE id = ?").run(keyId);
    return c.json({ success: true, message: "API key deleted successfully" });
  } catch (error) {
    return serverError(c, error, "Error deleting API key");
  }
});

apiKeys.patch("/:keyId", async (c) => {
  const keyId = c.req.param("keyId");
  try {
    const { name, enabled } = await c.req.json();
    const userId = c.get("user")!.id;

    const denied = ownershipError(c, keyId, userId, "update");
    if (denied) return denied;

    const result = await getAuth().api.updateApiKey({
      body: { keyId, userId, name, enabled },
    });

    return c.json({
      success: true,
      key: result,
      message: "API key updated successfully",
    });
  } catch (error) {
    return serverError(c, error, "Error updating API key");
  }
});

export default apiKeys;
