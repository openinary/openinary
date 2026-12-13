import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, test } from "node:test";
import type { Dialect } from "shared";
import { testDialects, useTestDatabase } from "shared/testing";

/**
 * The /api-keys routes on a throwaway instance of `dialect`. Run from
 * api-keys.test.ts (SQLite) and api-keys.postgres.test.ts: the app's database
 * is one per process, so one dialect per test file.
 */
export function apiKeysSuite(dialect: Dialect) {
  const { skip } = testDialects().find((d) => d.name === dialect)!;
  describe(`api keys (${dialect})`, { skip }, () => {
    // Regression: the routes queried apiKey.userId after the column became
    // referenceId, so list, delete and update all answered 500.
    test("an API key can list, rename and delete keys", async () => {
      await useTestDatabase(dialect);
      process.env.BETTER_AUTH_SECRET = "x".repeat(32);

      const { getAuth } = await import("shared/auth");
      const { default: apiKeys } = await import("./api-keys");

      const auth = await getAuth();
      // Generated per run: a throwaway account, never a real credential.
      const { user } = await auth.api.signUpEmail({
        body: { email: "admin@example.com", password: `T1!${randomUUID()}`, name: "Admin" },
      });
      const { key } = await auth.api.createApiKey({ body: { userId: user.id } });
      const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

      const created = await (
        await apiKeys.request("/create", { method: "POST", headers, body: JSON.stringify({ name: "second" }) })
      ).json();
      const id = created.apiKey.id;

      const list = await apiKeys.request("/list", { headers });
      assert.equal(list.status, 200);
      // The dashboard offers x-api-key too: it must not answer 401.
      assert.equal((await apiKeys.request("/list", { headers: { "x-api-key": key } })).status, 200);
      const { keys } = (await list.json()) as {
        keys: { id: string; enabled: unknown; rateLimitEnabled: unknown; createdAt: unknown }[];
      };
      assert.equal(keys.length, 2);
      // Same shape on both dialects, as documented.
      for (const listed of keys) {
        assert.equal(listed.enabled, true);
        assert.equal(typeof listed.rateLimitEnabled, "boolean");
        assert.match(String(listed.createdAt), /^\d{4}-\d\d-\d\dT.*Z$/);
      }

      const patched = await apiKeys.request(`/${id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ name: "renamed" }),
      });
      assert.equal(patched.status, 200);

      // Someone else's key: 403, a missing one: 404.
      const other = await auth.api.signUpEmail({
        body: { email: "other@example.com", password: `T1!${randomUUID()}`, name: "Other" },
      });
      const otherKey = await auth.api.createApiKey({ body: { userId: other.user.id } });
      assert.equal((await apiKeys.request(`/${otherKey.id}`, { method: "DELETE", headers })).status, 403);
      assert.equal((await apiKeys.request(`/missing`, { method: "DELETE", headers })).status, 404);

      const deleted = await apiKeys.request(`/${id}`, { method: "DELETE", headers });
      assert.equal(deleted.status, 200);
      assert.equal((await (await apiKeys.request("/list", { headers })).json()).keys.length, 1);
    });

    // A key over its rate limit is valid: 429 with Retry-After, never 401.
    test("a rate-limited key answers 429 with Retry-After", async () => {
      await useTestDatabase(dialect);
      process.env.BETTER_AUTH_SECRET = "x".repeat(32);

      const { getAuth } = await import("shared/auth");
      const { getDatabase } = await import("shared");
      const { default: apiKeys } = await import("./api-keys");

      const auth = await getAuth();
      const { user } = await auth.api.signUpEmail({
        body: { email: "limited@example.com", password: `T1!${randomUUID()}`, name: "Limited" },
      });
      const created = await auth.api.createApiKey({ body: { userId: user.id } });
      const db = await getDatabase();
      // Not the first account, so not an admin: give it a role that may use keys.
      await db.updateTable("user").set({ role: "admin" }).where("id", "=", user.id).execute();
      // A short window, so Retry-After can only come from Better Auth's wait.
      await db
        .updateTable("apiKey")
        .set({ rateLimitMax: 2, rateLimitTimeWindow: 10_000 })
        .where("id", "=", created.id)
        .execute();
      const headers = { Authorization: `Bearer ${created.key}` };

      assert.equal((await apiKeys.request("/list", { headers })).status, 200);
      assert.equal((await apiKeys.request("/list", { headers })).status, 200);
      const limited = await apiKeys.request("/list", { headers });
      assert.equal(limited.status, 429);
      const retryAfter = Number(limited.headers.get("Retry-After"));
      assert.ok(retryAfter >= 1 && retryAfter <= 10, `Retry-After ${retryAfter}`);
      const body = (await limited.json()) as { code: string; retryAfter: number };
      assert.equal(body.code, "RATE_LIMITED");
      assert.equal(body.retryAfter, retryAfter);
      // Only routes that need the key answer 429: a public route, or a
      // session cookie, still gets through (authenticateRequest gives false).
      const { Hono } = await import("hono");
      const { authenticateRequest } = await import("../middleware/auth");
      const probe = new Hono().get("/", async (c) => {
        const result = await authenticateRequest(c as never);
        return c.json({ result: result instanceof Response ? result.status : result });
      });
      assert.deepEqual(await (await probe.request("/", { headers })).json(), { result: false });
      // A wrong key is still a 401.
      const wrong = await apiKeys.request("/list", { headers: { Authorization: "Bearer nope" } });
      assert.equal(wrong.status, 401);
    });

    test("API_KEY_RATE_LIMIT_* moves keys on the applied limit, and back", async () => {
      await useTestDatabase(dialect);
      process.env.BETTER_AUTH_SECRET = "x".repeat(32);

      const { getAuth } = await import("shared/auth");
      const { getDatabase, readApiKeyRateLimit, syncApiKeyRateLimits } = await import("shared");

      const auth = await getAuth();
      const { user } = await auth.api.signUpEmail({
        body: { email: "sync@example.com", password: `T1!${randomUUID()}`, name: "Sync" },
      });
      const stock = await auth.api.createApiKey({ body: { userId: user.id } });
      const custom = await auth.api.createApiKey({ body: { userId: user.id } });
      const db = await getDatabase();
      await db.updateTable("apiKey").set({ rateLimitMax: 7 }).where("id", "=", custom.id).execute();
      const limitOf = async (id: string) =>
        db
          .selectFrom("apiKey")
          .select(["rateLimitMax", "rateLimitTimeWindow"])
          .where("id", "=", id)
          .executeTakeFirstOrThrow();

      const raised = readApiKeyRateLimit({ API_KEY_RATE_LIMIT_MAX: "5000", API_KEY_RATE_LIMIT_WINDOW_MS: "1000" });
      // Keys made by the tests before this one move too.
      assert.ok((await syncApiKeyRateLimits(db, raised)) >= 1);
      assert.deepEqual(await limitOf(stock.id), { rateLimitMax: 5000, rateLimitTimeWindow: 1000 });
      // A key changed by hand keeps its own limit.
      assert.equal((await limitOf(custom.id)).rateLimitMax, 7);
      // Starting again with the same variables changes nothing.
      assert.equal(await syncApiKeyRateLimits(db, raised), 0);
      // Turned off: no row is touched.
      assert.equal(await syncApiKeyRateLimits(db, readApiKeyRateLimit({ API_KEY_RATE_LIMIT_MAX: "0" })), 0);
      assert.equal((await limitOf(stock.id)).rateLimitMax, 5000);
      // Unset: back to the default.
      assert.ok((await syncApiKeyRateLimits(db, readApiKeyRateLimit({}))) >= 1);
      assert.deepEqual(await limitOf(stock.id), { rateLimitMax: 100, rateLimitTimeWindow: 60000 });
    });
  });
}
