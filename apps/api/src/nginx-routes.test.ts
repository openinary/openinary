import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// The Docker image serves the dashboard and the API behind one nginx, which
// forwards /api/* to the API only for the paths it lists. A route the API
// adds without a location there answers the dashboard with Next's 404.
test("nginx forwards every instance route of the API", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const index = read("./index.ts");
  const nginx = read("../../../docker/nginx.conf");
  const routes = index.match(/const INSTANCE_ROUTE = \/\^\\\/\(([^)]+)\)/)?.[1].split("|");
  assert.ok(routes?.length, "INSTANCE_ROUTE not found in index.ts");
  const locations = [...nginx.matchAll(/location\s+(?:~\s+\^?)?(\S+)\s*\{/g)].map((m) => m[1]);
  // health has its own location = /health outside /api.
  for (const route of routes.filter((r) => r !== "health")) {
    const forwarded = locations.some(
      (l) => l === `/api/${route}` || (l.startsWith("/api/(") && l.includes(route)),
    );
    assert.ok(forwarded, `docker/nginx.conf has no location for /api/${route}`);
  }
});
