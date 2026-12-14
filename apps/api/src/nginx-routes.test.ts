import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// The Docker image serves the static dashboard and the API behind one nginx.
// Any /api/* the API answers must reach it: past this catch-all the request
// would get the dashboard's index.html. Better Auth keeps its /api/auth prefix.
test("nginx forwards /api/* to the API, /api/auth/* with its prefix", () => {
  const nginx = readFileSync(new URL("../../../docker/nginx.conf", import.meta.url), "utf8");
  const block = (location: string) => {
    const start = nginx.indexOf(`location ${location} {`);
    return start < 0 ? "" : nginx.slice(start, nginx.indexOf("}", start));
  };
  assert.match(block("/api/"), /proxy_pass http:\/\/api_backend\/;/);
  assert.match(block("/api/auth/"), /proxy_pass http:\/\/api_backend;/);
  assert.match(block("/"), /try_files \$uri \/index\.html;/);
});
