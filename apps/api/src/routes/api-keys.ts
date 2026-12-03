import { Hono, type Context } from "hono";
import { getDatabase } from "shared";
import { getAuth } from "shared/auth";
import { apiKeyAuth, AuthVariables, bucketIdOfKey, requirePermission } from "../middleware/auth";
import { DEFAULT_BUCKET } from "../config/buckets";
import { logger, serializeError } from "@openinary/core";
import { actorOf, recordEvent } from "../utils/events";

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

const isoOrNull = (value: Date | string | number | null) =>
  value == null ? null : new Date(value).toISOString();

/** 404 or 403 unless `keyId` belongs to `userId`; null when it does. */
async function ownershipError(c: Context, keyId: string, userId: string, action: string) {
  const key = await (await getDatabase())
    .selectFrom("apiKey")
    .select("referenceId")
    .where("id", "=", keyId)
    .executeTakeFirst();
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

    // One key, one bucket: a connected bucket's id, or the default bucket
    // when none is given.
    const keyBucket = bucketId ?? DEFAULT_BUCKET;
    const known =
      keyBucket === DEFAULT_BUCKET ||
      (typeof keyBucket === "string" &&
        !!(await (await getDatabase())
          .selectFrom("storage_bucket")
          .select("id")
          .where("id", "=", keyBucket)
          .executeTakeFirst()));
    if (!known) {
      return c.json({ error: "Bad request", message: "Unknown bucket" }, 400);
    }

    const result = await (await getAuth()).api.createApiKey({
      body: {
        name: name || "API Key",
        userId,
        expiresIn: expiresIn || 365 * 24 * 60 * 60,
        metadata: { bucketId: keyBucket },
      },
    });

    if (result && "key" in result) {
      void recordEvent({ actor: actorOf(c), action: "key.create", target: result.name ?? "API Key" });
      return c.json({
        success: true,
        apiKey: {
          id: result.id,
          key: result.key,
          name: result.name,
          start: result.start,
          createdAt: result.createdAt,
          expiresAt: result.expiresAt,
          bucketId: keyBucket,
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

apiKeys.get("/list", async (c) => {
  try {
    const rows = await (await getDatabase())
      .selectFrom("apiKey")
      .select([
        "id",
        "name",
        "start",
        "prefix",
        "enabled",
        "expiresAt",
        "createdAt",
        "updatedAt",
        "remaining",
        "rateLimitEnabled",
        "metadata",
        "lastRequest",
      ])
      .where("referenceId", "=", c.get("user")!.id)
      .orderBy("createdAt", "desc")
      .execute();
    // Same shape on both dialects: booleans (0/1 on SQLite) and ISO timestamps
    // (Dates on Postgres), as documented.
    const keys = rows.map((row) => ({
      ...row,
      enabled: !!row.enabled,
      rateLimitEnabled: !!row.rateLimitEnabled,
      expiresAt: isoOrNull(row.expiresAt),
      createdAt: isoOrNull(row.createdAt),
      updatedAt: isoOrNull(row.updatedAt),
      lastRequest: isoOrNull(row.lastRequest),
      // A key belongs to whoever made it, so this list is theirs alone.
      createdBy: c.get("user")!.name || c.get("user")!.email,
    }));

    return c.json({
      success: true,
      // Each key's bucket; keys made before buckets could be chosen are the default's.
      keys: keys.map(({ metadata, ...key }) => ({
        ...key,
        bucketId: bucketIdOfKey(metadata) ?? DEFAULT_BUCKET,
      })),
    });
  } catch (error) {
    return serverError(c, error, "Error listing API keys");
  }
});

apiKeys.delete("/:keyId", async (c) => {
  const keyId = c.req.param("keyId");
  try {
    const denied = await ownershipError(c, keyId, c.get("user")!.id, "delete");
    if (denied) return denied;

    const db = await getDatabase();
    const gone = await db.selectFrom("apiKey").select("name").where("id", "=", keyId).executeTakeFirst();
    await db.deleteFrom("apiKey").where("id", "=", keyId).execute();
    void recordEvent({ actor: actorOf(c), action: "key.revoke", target: gone?.name ?? "API Key" });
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

    const denied = await ownershipError(c, keyId, userId, "update");
    if (denied) return denied;

    const result = await (await getAuth()).api.updateApiKey({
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
