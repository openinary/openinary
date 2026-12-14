import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

import { gate } from "../worker";

// worker.ts's gate against a fake /admin/check: who gets in, who is sent to
// sign in, and that every doubt (an error, the server down) means no.
test("gate", async () => {
  let answer = 204;
  let cookie = "";
  const server = createServer((req, res) => {
    cookie = req.headers.cookie ?? "";
    res.statusCode = answer;
    res.end();
  }).listen(0);
  await new Promise((r) => server.once("listening", r));
  const env = {
    SERVER_URL: `http://localhost:${(server.address() as AddressInfo).port}`,
    APP_URL: "https://app.example",
  };
  const req = (path = "/users/u1") => new Request(`https://admin.example${path}`, { headers: { cookie: "s=1" } });

  try {
    assert.equal(await gate(req(), env), null);
    assert.equal(cookie, "s=1", "the session cookie is forwarded");

    answer = 401;
    const signIn = await gate(req(), env);
    assert.equal(signIn?.status, 302);
    assert.equal(signIn?.headers.get("location"), "https://app.example/");

    for (answer of [403, 500]) assert.equal((await gate(req(), env))?.status, 403);

    answer = 403;
    assert.equal(await gate(req("/assets/index-abc.js"), env), null, "hashed bundles skip the check");
  } finally {
    server.close();
  }
  const down = await gate(req(), { ...env, SERVER_URL: "http://localhost:1" });
  assert.equal(down?.status, 403);
});
