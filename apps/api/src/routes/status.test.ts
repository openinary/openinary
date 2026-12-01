import { test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { Hono } from "hono";
import { createTransformRoute, enginePathsIn } from "@openinary/core";
import { createStatusRoute, createVideoStatusRoute } from "./status";

const estimate = {
  phase: "processing",
  progress: 0.42,
  estimatedSeconds: 6,
  estimatedRange: [6, 9],
  retryAfter: 6,
};

function appWith(prefix: string, lookups: Array<{ filePath: string; params: unknown }> = []) {
  const queue = {
    getJobByPath: async (filePath: string, params: unknown) => {
      lookups.push({ filePath, params });
      return { id: "j1", status: "processing", progress: 42 };
    },
    estimate: async () => estimate,
    enqueueTransform: async () => "j1",
  };
  const storage = { existsOriginal: async () => true, exists: async () => false };
  const deps = { storage, queue, paths: enginePathsIn(tmpdir()) } as any;
  return new Hono()
    .route(`${prefix}/t`, createTransformRoute(deps, prefix))
    .route(`${prefix}/status`, createStatusRoute(deps))
    .route(`${prefix}/video-status`, createVideoStatusRoute(deps));
}

const processingJob = {
  status: "processing",
  progress: 42,
  phase: "processing",
  estimatedSeconds: 6,
  estimatedRange: [6, 9],
  retryAfter: 6,
};

// The default bucket answers at the root and every bucket under /b/{id}: a
// 202 from /b/{id}/t/... used to point at the default bucket's status route,
// where the job is not.
for (const prefix of ["", "/b/acme"]) {
  test(`the 202 status URL resolves to the job the transform queued (prefix "${prefix}")`, async () => {
    const lookups: Array<{ filePath: string; params: unknown }> = [];
    const app = appWith(prefix, lookups);

    const queued = await app.request(`${prefix}/t/w_640,q_80/videos/clip.mp4`);
    assert.equal(queued.status, 202);
    const { statusUrl } = (await queued.json()) as { statusUrl: string };
    assert.equal(statusUrl, `${prefix}/status/w_640,q_80/videos/clip.mp4`);

    const response = await app.request(statusUrl);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Deprecation"), null);
    assert.deepEqual(await response.json(), processingJob);
    // Same key the transform used: the transformation segment is params, not path
    assert.deepEqual(lookups.at(-1), {
      filePath: "videos/clip.mp4",
      params: { width: 640, quality: 80 },
    });
  });

  test(`/video-status still answers, flagged deprecated (prefix "${prefix}")`, async () => {
    const app = appWith(prefix);
    const response = await app.request(`${prefix}/video-status/w_640,q_80/videos/clip.mp4`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), processingJob);
    assert.match(response.headers.get("Deprecation") ?? "", /^@\d+$/);
    assert.equal(
      response.headers.get("Link"),
      `<${prefix}/status/w_640,q_80/videos/clip.mp4>; rel="successor-version"`,
    );
  });
}

test("a 202 carries the headers a cross-origin HEAD needs", async () => {
  const response = await appWith("").request("/t/w_640/videos/clip.mp4", { method: "HEAD" });
  assert.equal(response.status, 202);
  assert.equal(response.headers.get("X-Media-Status"), "processing");
  assert.equal(response.headers.get("X-Video-Status"), "processing");
  assert.equal(response.headers.get("Retry-After"), "6");
  assert.equal(response.headers.get("X-Processing-Progress"), "0.42");
  const exposed = response.headers.get("Access-Control-Expose-Headers") ?? "";
  for (const name of ["Retry-After", "X-Media-Status", "X-Processing-Progress"]) {
    assert.ok(exposed.includes(name), `${name} exposed`);
  }
});
