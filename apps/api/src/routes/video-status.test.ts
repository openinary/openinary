import { test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { Hono } from "hono";
import { createTransformRoute, enginePathsIn } from "@openinary/core";
import { createVideoStatusRoute } from "./video-status";

const estimate = {
  phase: "processing",
  progress: 0.42,
  estimatedSeconds: 6,
  estimatedRange: [6, 9],
  retryAfter: 6,
};

// The default bucket answers at the root and every bucket under /b/{id}: a
// 202 from /b/{id}/t/... used to point at the default bucket's /video-status,
// where the job is not.
for (const prefix of ["", "/b/acme"]) {
  test(`the 202 status URL resolves to the job the transform queued (prefix "${prefix}")`, async () => {
    const lookups: Array<{ filePath: string; params: unknown }> = [];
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
    const app = new Hono()
      .route(`${prefix}/t`, createTransformRoute(deps, prefix))
      .route(`${prefix}/video-status`, createVideoStatusRoute(deps));

    const queued = await app.request(`${prefix}/t/w_640,q_80/videos/clip.mp4`);
    assert.equal(queued.status, 202);
    const { statusUrl } = (await queued.json()) as { statusUrl: string };
    assert.equal(statusUrl, `${prefix}/video-status/w_640,q_80/videos/clip.mp4`);

    const response = await app.request(statusUrl);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      status: "processing",
      progress: 42,
      phase: "processing",
      estimatedSeconds: 6,
      estimatedRange: [6, 9],
      retryAfter: 6,
    });
    // Same key the transform used: the transformation segment is params, not path
    assert.deepEqual(lookups.at(-1), {
      filePath: "videos/clip.mp4",
      params: { width: 640, quality: 80 },
    });
  });
}
