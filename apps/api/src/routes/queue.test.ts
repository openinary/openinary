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
