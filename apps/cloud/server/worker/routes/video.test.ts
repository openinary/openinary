// /video-status bodies, byte for byte: the dashboard and integrators read the
// same JSON from the Cloud as from a self-hosted server.

import assert from "node:assert/strict";

process.env.BETTER_AUTH_SECRET ??= "check-secret-long-enough-to-not-warn-xx";
process.env.BETTER_AUTH_URL ??= "http://localhost:3100";
process.env.CORS_ORIGIN ??= "https://app.openinary.dev";
process.env.DATABASE_URL ??= "postgresql://u:p@localhost/db";

const { jobStatusBody } = await import("./video.js");

const startedAt = Date.UTC(2026, 0, 2, 3, 4, 5);

assert.equal(
  JSON.stringify(
    jobStatusBody(
      {
        status: "processing",
        progress: 42,
        error: null,
        startedAt,
        completedAt: null,
      },
      {
        phase: "processing",
        progress: 0.42,
        estimatedSeconds: 12,
        estimatedRange: [12, 18],
        retryAfter: 5,
      },
    ),
  ),
  '{"status":"processing","progress":42,"startedAt":"2026-01-02T03:04:05.000Z","phase":"processing","estimatedSeconds":12,"estimatedRange":[12,18],"retryAfter":5}',
);

assert.equal(
  JSON.stringify(
    jobStatusBody(
      {
        status: "error",
        progress: 0,
        error: "boom",
        startedAt,
        completedAt: startedAt + 1000,
      },
      null,
    ),
  ),
  '{"status":"error","progress":0,"startedAt":"2026-01-02T03:04:05.000Z","completedAt":"2026-01-02T03:04:06.000Z","error":"boom"}',
);

assert.equal(
  JSON.stringify(
    jobStatusBody(
      {
        status: "pending",
        progress: 0,
        error: null,
        startedAt: null,
        completedAt: null,
      },
      {
        phase: "waking",
        progress: 0,
        estimatedSeconds: 30,
        estimatedRange: [30, 60],
        retryAfter: 30,
      },
    ),
  ),
  '{"status":"pending","progress":0,"phase":"waking","estimatedSeconds":30,"estimatedRange":[30,60],"retryAfter":30}',
);

console.log("video status body: ok");
