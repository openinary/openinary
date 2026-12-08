import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import { describe, test } from "node:test";
import type { Dialect } from "shared";
import { testDialects, useTestDatabase } from "shared/testing";

// Log destinations connected from the dashboard, end to end against a fake
// OTLP/HTTP receiver: the test record sent on save, what the API shows (never
// a header value), what the database keeps (sealed), and real delivery
// records reaching every enabled destination. Run from
// log-destinations.test.ts (SQLite) and log-destinations.postgres.test.ts.

type Received = { path: string; headers: http.IncomingHttpHeaders; body: string };

/** Answers 401 unless the Authorization header matches `token`. */
function fakeOtlp(token: string): Promise<{ url: string; received: Received[]; close: () => void }> {
  const received: Received[] = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      received.push({ path: req.url ?? "", headers: req.headers, body });
      if (req.headers.authorization !== `Bearer ${token}`) {
        res.statusCode = 401;
        res.end("invalid token");
        return;
      }
      res.setHeader("Content-Type", "application/json");
      res.end("{}");
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      resolve({
        url: `http://127.0.0.1:${port}/v1/logs`,
        received,
        close: () => {
          server.closeAllConnections();
          server.close();
        },
      });
    }),
  );
}

// Generated per run: throwaway tokens for a fake receiver, never real ones.
const TOKEN = `test-token-${randomUUID()}`;

export function logDestinationsSuite(dialect: Dialect) {
  const { skip } = testDialects().find((d) => d.name === dialect)!;
  describe(`log destinations (${dialect})`, { skip }, () => {
    test("saved after a test record, sealed at rest, and fed every delivery", async (t) => {
      await useTestDatabase(dialect);
      process.env.BETTER_AUTH_SECRET = "x".repeat(32);
      process.env.API_SECRET = "s".repeat(32);
      for (const name of Object.keys(process.env)) if (name.startsWith("OTEL_")) delete process.env[name];
      const otlp = await fakeOtlp(TOKEN);
      t.after(otlp.close);
      const { getAuth } = await import("shared/auth");
      const { getDatabase } = await import("shared");
      const { default: app } = await import("../index");
      const otel = await import("../utils/otel");
      t.after(() => otel.shutdownOtel());

      const auth = await getAuth();
      // Generated per run: a throwaway account, never a real credential.
      const { user } = await auth.api.signUpEmail({
        body: { email: "admin@example.com", password: `T1!${randomUUID()}`, name: "Admin" },
      });
      const { key } = await auth.api.createApiKey({ body: { userId: user.id } });
      const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
      const call = (path: string, method: string, body?: unknown) =>
        app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });

      // Nothing configured: nothing listed, the SDK not even started.
      assert.deepEqual(await (await call("/log-destinations", "GET")).json(), { destinations: [] });
      assert.deepEqual(otel.activeLogDestinations(), []);

      // Invalid input never reaches the network.
      const invalid = await call("/log-destinations", "POST", { name: "X", endpoint: "https://<host>/v1/logs" });
      assert.equal(invalid.status, 400);
      assert.equal(otlp.received.length, 0);

      // A destination that refuses the test record is not saved, and says why.
      const refused = await call("/log-destinations", "POST", {
        name: "Axiom",
        provider: "axiom",
        endpoint: otlp.url,
        headers: [{ name: "Authorization", value: "Bearer wrong" }],
      });
      assert.equal(refused.status, 422);
      assert.match((await refused.json()).error, /refused a test log: 401 invalid token/);
      assert.equal((await (await getDatabase()).selectFrom("log_destination").selectAll().execute()).length, 0);

      // The right token: one test record, then saved.
      const created = await call("/log-destinations", "POST", {
        name: "Axiom",
        provider: "axiom",
        endpoint: otlp.url,
        headers: [
          { name: "Authorization", value: `Bearer ${TOKEN}` },
          { name: "X-Axiom-Dataset", value: "openinary" },
        ],
      });
      assert.equal(created.status, 201);
      const { destination } = await created.json();
      const test = otlp.received.at(-1)!;
      assert.equal(test.headers["x-axiom-dataset"], "openinary");
      assert.match(test.body, /openinary\.destination_test/);
      // What comes back: names and a hint, never the value.
      assert.deepEqual(destination.headers, [
        { name: "Authorization", hint: `••••${TOKEN.slice(-4)}` },
        { name: "X-Axiom-Dataset", hint: "••••nary" },
      ]);
      assert.ok(!JSON.stringify(destination).includes(TOKEN));
      const row = await (await getDatabase()).selectFrom("log_destination").selectAll().executeTakeFirstOrThrow();
      assert.ok(!row.headers_enc.includes(TOKEN) && row.headers_enc.startsWith("v1."));
      assert.deepEqual(otel.activeLogDestinations(), [destination.id]);

      // A delivery reaches it as an OTLP log record, with the stored headers.
      const before = otlp.received.length;
      otel.recordDelivery({
        route: "t",
        path: "w_100/photos/cat.jpg",
        method: "GET",
        status: 200,
        outcome: "cache",
        durationMs: 12,
        dashboard: false,
      });
      await otel.flushOtel();
      const exported = otlp.received.slice(before);
      assert.equal(exported.length, 1);
      assert.equal(exported[0].headers.authorization, `Bearer ${TOKEN}`);
      assert.match(exported[0].body, /openinary\.delivery/);
      assert.match(exported[0].body, /photos\/cat\.jpg/);

      // Renaming doesn't re-test; a header sent without its value keeps it.
      const sent = otlp.received.length;
      const renamed = await call(`/log-destinations/${destination.id}`, "PATCH", { name: "Axiom (prod)" });
      assert.equal((await renamed.json()).destination.name, "Axiom (prod)");
      assert.equal(otlp.received.length, sent);
      const kept = await call(`/log-destinations/${destination.id}`, "PATCH", {
        headers: [{ name: "Authorization" }],
      });
      assert.equal(kept.status, 200);
      assert.equal(otlp.received.at(-1)!.headers.authorization, `Bearer ${TOKEN}`);
      assert.equal(otlp.received.at(-1)!.headers["x-axiom-dataset"], undefined);
      // A header with no stored value to keep has to be filled in.
      const missing = await call(`/log-destinations/${destination.id}`, "PATCH", { headers: [{ name: "X-New" }] });
      assert.equal(missing.status, 422);

      // Re-test on demand.
      assert.equal((await call(`/log-destinations/${destination.id}/test`, "POST")).status, 200);

      // Turned off: kept, but nothing more is sent to it.
      const off = await call(`/log-destinations/${destination.id}`, "PATCH", { enabled: false });
      assert.equal((await off.json()).destination.enabled, false);
      assert.deepEqual(otel.activeLogDestinations(), []);

      // The OTEL_* destination is listed read-only, without its header values.
      process.env.OTEL_EXPORTER_OTLP_ENDPOINT = "http://collector:4318/";
      process.env.OTEL_EXPORTER_OTLP_HEADERS = `api-key=${TOKEN}`;
      const listed = (await (await call("/log-destinations", "GET")).json()).destinations;
      delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
      delete process.env.OTEL_EXPORTER_OTLP_HEADERS;
      assert.deepEqual(listed[0], {
        id: "env",
        name: "Environment",
        source: "env",
        provider: "env",
        endpoint: "http://collector:4318/v1/logs",
        headers: [{ name: "api-key", hint: "••••" }],
        enabled: true,
        createdAt: null,
      });
      assert.ok(!JSON.stringify(listed).includes(TOKEN));

      assert.equal((await call(`/log-destinations/${destination.id}`, "DELETE")).status, 204);
      assert.equal((await call(`/log-destinations/${destination.id}`, "DELETE")).status, 404);
    });
  });
}
