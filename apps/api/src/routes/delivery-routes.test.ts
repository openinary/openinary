import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { createTransformRoute, enginePathsIn } from "@openinary/core";
import { sign } from "@openinary/core/url";
import { createAuthenticatedRoute } from "./authenticated";
import { createDownloadRoute } from "./download";
import { createDownloadFolderRoute } from "./download-folder";

const SECRET = "test-secret";
const signature = (transform: string, filePath: string) =>
  sign(transform ? `${transform}/${filePath}` : filePath, SECRET);

const missingEverywhere = (asked: string[]) => ({
  existsOriginal: async (path: string) => {
    asked.push(path);
    return false;
  },
  invalidateAllCacheEntries: () => {},
});

// The signature used to be checked against the undecoded path, so a signed
// URL for "a, b.png" (sent as a%2C%20b.png) was refused.
test("/authenticated verifies and looks up the decoded path", async () => {
  const asked: string[] = [];
  const app = new Hono().route(
    "/authenticated",
    createAuthenticatedRoute({
      storage: missingEverywhere(asked),
      queue: {},
      paths: enginePathsIn(tmpdir()),
      apiSecret: SECRET,
    } as any),
  );
  const response = await app.request(
    `/authenticated/s--${signature("w_300", "photos/a, b.png")}/w_300/photos/a%2C%20b.png`,
  );
  assert.equal(response.status, 404);
  assert.deepEqual(asked, ["photos/a, b.png"]);
});

test("routes read the path below their own mount, not a hard-coded one", async () => {
  const asked: string[] = [];
  const deps = {
    storage: missingEverywhere(asked),
    queue: {},
    paths: enginePathsIn(tmpdir()),
    apiSecret: SECRET,
  } as any;
  const app = new Hono()
    .route("/b/:bucket/t", createTransformRoute(deps))
    .route("/signed", createAuthenticatedRoute(deps));

  await app.request("/b/acme/t/w_300/t/photo.png");
  await app.request(`/signed/s--${signature("w_300", "t/photo.png")}/w_300/t/photo.png`);

  assert.deepEqual(asked, ["t/photo.png", "t/photo.png"]);
});

// Transform params on a type that can't be transformed are a 400 on /t/. A
// signature only decides who may request a URL, so the same request has to
// fail the same way once signed instead of passing as a 200 audio/wav body.
test("a 400 from the service is a 400 on both /t and /authenticated", async () => {
  const dir = await mkdtemp(join(tmpdir(), "untransformable-"));
  try {
    const paths = enginePathsIn(dir);
    await mkdir(join(paths.public, "audio"), { recursive: true });
    await writeFile(join(paths.public, "audio", "sfx.wav"), "RIFF");
    const deps = { storage: null, queue: {}, paths, apiSecret: SECRET } as any;
    const app = new Hono()
      .route("/t", createTransformRoute(deps))
      .route("/authenticated", createAuthenticatedRoute(deps));
    assert.equal((await app.request("/t/w_500/audio/sfx.wav")).status, 400);
    const signed = signature("w_500", "audio/sfx.wav");
    assert.equal((await app.request(`/authenticated/s--${signed}/w_500/audio/sfx.wav`)).status, 400);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// Without a bucket, request paths are joined onto the public folder. Hono only
// decodeURI's, so "..%2F" reached that join as "../" and read any file the
// process could.
test("no delivery route reads outside the public folder", async () => {
  const dir = await mkdtemp(join(tmpdir(), "traversal-"));
  try {
    const paths = enginePathsIn(dir);
    await mkdir(paths.public, { recursive: true });
    await writeFile(join(dir, "secret.txt"), "secret");
    await writeFile(join(paths.public, "ok.txt"), "ok");
    const deps = { storage: null, queue: {}, paths, apiSecret: SECRET } as any;
    const app = new Hono()
      .route("/t", createTransformRoute(deps))
      .route("/authenticated", createAuthenticatedRoute(deps))
      .route("/download", createDownloadRoute(deps))
      .route("/download-folder", createDownloadFolderRoute(deps));

    assert.equal(await (await app.request("/download/ok.txt")).text(), "ok", "a normal path still works");
    for (const url of [
      "/t/..%2Fsecret.txt",
      "/t/w_10/..%2F..%2Fsecret.txt",
      "/t/%2E%2E/secret.txt",
      "/t/..%5Csecret.txt",
      "/t/a%00.txt",
      `/authenticated/s--${signature("", "secret.txt")}/..%2Fsecret.txt`,
      "/download/..%2Fsecret.txt",
      "/download/sub%2F..%2F..%2Fsecret.txt",
      "/download-folder/..%2F",
    ]) {
      const response = await app.request(url);
      assert.ok([400, 404].includes(response.status), `${url} answered ${response.status}`);
      assert.doesNotMatch(await response.text(), /secret/, url);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// The self-hosted download kept its own ten-type map, so a stored .heic or
// .svg went out as application/octet-stream while the Cloud labelled it.
test("/download labels every type the shared media table knows", async () => {
  const dir = await mkdtemp(join(tmpdir(), "download-type-"));
  try {
    const paths = enginePathsIn(dir);
    await mkdir(paths.public, { recursive: true });
    await writeFile(join(paths.public, "shot.heic"), "x");
    const app = new Hono().route(
      "/download",
      createDownloadRoute({ storage: null, queue: {}, paths } as any),
    );
    const response = await app.request("/download/shot.heic");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "image/heic");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("/download streams the original from the bucket", async () => {
  const app = new Hono().route(
    "/download",
    createDownloadRoute({
      storage: {
        downloadOriginal: async () => assert.fail("buffered the whole original"),
        downloadOriginalStream: async (path: string) => ({
          stream: new Blob([`bytes of ${path}`]).stream(),
          contentLength: `bytes of ${path}`.length,
        }),
      },
      queue: {},
      paths: enginePathsIn(tmpdir()),
    } as any),
  );
  const response = await app.request("/download/clips/a.mp4");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Length"), "20");
  assert.match(response.headers.get("Content-Disposition") ?? "", /^attachment; filename="a.mp4"/);
  assert.equal(await response.text(), "bytes of clips/a.mp4");
});
