import assert from "node:assert/strict";
import { test } from "node:test";
import { useTestDatabase } from "shared/testing";

test("isNewer compares x.y.z", async () => {
  const { isNewer } = await import("./dashboard");
  assert.equal(isNewer("0.12.0", "0.11.7"), true);
  assert.equal(isNewer("v0.11.7", "0.11.7"), false);
  assert.equal(isNewer("0.11.7", "latest"), false);
});

// The dashboard's sign-in and setup used to be Next.js routes: they now
// answer on the API, at the paths nginx forwards to it.
test("setup, then Better Auth signs the admin in", async () => {
  await useTestDatabase("sqlite");
  process.env.BETTER_AUTH_SECRET = "x".repeat(32);
  const { default: dashboard } = await import("./dashboard");
  const json = { "Content-Type": "application/json" };

  assert.deepEqual(await (await dashboard.request("/check-setup")).json(), { setupComplete: false });
  assert.equal((await (await dashboard.request("/api/auth/config")).json()).passwordLogin, true);

  const weak = await dashboard.request("/api/auth/setup", { method: "POST", headers: json, body: JSON.stringify({ email: "a@example.com", password: "short", name: "A" }) });
  assert.equal(weak.status, 400);

  // A throwaway account on a throwaway database.
  const body = { email: "admin@example.com", password: `T1!${crypto.randomUUID()}`, name: "Admin" };
  const setup = await dashboard.request("/api/auth/setup", { method: "POST", headers: json, body: JSON.stringify(body) });
  assert.equal(setup.status, 201);
  assert.deepEqual(await (await dashboard.request("/check-setup")).json(), { setupComplete: true });

  const again = await dashboard.request("/api/auth/setup", { method: "POST", headers: json, body: JSON.stringify(body) });
  assert.equal(again.status, 403);

  const signIn = await dashboard.request("http://localhost:3000/api/auth/sign-in/email", {
    method: "POST",
    headers: json,
    body: JSON.stringify({ email: body.email, password: body.password }),
  });
  assert.equal(signIn.status, 200);
  assert.match(signIn.headers.get("set-cookie") ?? "", /better-auth\.session_token=/);
});
