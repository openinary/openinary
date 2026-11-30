import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { derivativeCachePath, enginePathsIn } from "@openinary/core";
import { createStorageRoute } from "./storage";

async function localApp() {
  const dir = await mkdtemp(join(tmpdir(), "storage-route-"));
  const paths = enginePathsIn(dir);
  await mkdir(paths.public, { recursive: true });
  await mkdir(paths.cache, { recursive: true });
  const jobsDeleted: string[] = [];
  const store = {
    deleteJobsByFilePath: async (filePath: string) => (jobsDeleted.push(filePath), 1),
  };
  const app = new Hono().route(
    "/storage",
    createStorageRoute({ storage: null, queue: { store }, paths } as any),
  );
  return { dir, paths, app, jobsDeleted };
}

test("renaming a file drops its derivatives and the jobs keyed on the old path", async () => {
  const { dir, paths, app, jobsDeleted } = await localApp();
  try {
    await writeFile(join(paths.public, "clip.mp4"), "x");
    await writeFile(derivativeCachePath(paths.cache, "clip.mp4", { width: 100 }), "old");

    const response = await app.request("/storage/clip.mp4", {
      method: "PATCH",
      body: JSON.stringify({ name: "renamed.mp4" }),
      headers: { "Content-Type": "application/json" },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(jobsDeleted, ["clip.mp4"]);
    assert.deepEqual(await readdir(paths.cache), []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("deleting a missing file answers 404", async () => {
  const { dir, app } = await localApp();
  try {
    const response = await app.request("/storage/nope.png", { method: "DELETE" });
    assert.equal(response.status, 404);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
