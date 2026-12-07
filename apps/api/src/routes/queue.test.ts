import { test } from "node:test";
import assert from "node:assert/strict";
import { createQueueRoute } from "./queue";

// An unknown ?status= was cast to a JobStatus and answered an empty list.
test("GET /jobs refuses a status that is not a job status", async () => {
  const asked: string[] = [];
  const store = {
    getJobsByStatus: async (status: string) => {
      asked.push(status);
      return [];
    },
  };
  const app = createQueueRoute({ queue: { store } } as any);
  assert.equal((await app.request("/jobs?status=failed")).status, 400);
  assert.equal((await app.request("/jobs?status=error")).status, 200);
  assert.deepEqual(asked, ["error"]);
});

// The asset detail lists one video's renditions.
test("GET /jobs?path= answers only that file's jobs", async () => {
  const job = (id: string, file_path: string) => ({ id, file_path });
  const store = {
    getRecentJobs: async () => [job("1", "a/clip.mp4"), job("2", "b.mp4"), job("3", "a/clip.mp4")],
  };
  const app = createQueueRoute({ queue: { store } } as any);
  const res = await app.request(`/jobs?path=${encodeURIComponent("a/clip.mp4")}`);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).jobs.map((j: { id: string }) => j.id), ["1", "3"]);
});
