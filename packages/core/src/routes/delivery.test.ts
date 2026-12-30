import { test } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { respond, transformOutcome } from "./delivery";
import type { TransformResult } from "../services/transform.service";

const stream = () =>
  new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new Uint8Array([0, 1, 2]));
      c.close();
    },
  });

async function responseFor(result: TransformResult, filePath: string): Promise<Response> {
  const app = new Hono().get("/*", (c) => respond(c, result, filePath));
  return app.request(`/t/${filePath}`);
}

// @hono/node-server writes its own Content-Length only when it can measure the
// body, so forwarding ours on a buffer sends it twice (a framing error undici
// rejects), and dropping it on a stream sends the original chunked.
test("Content-Length is dropped for a buffer and kept for a stream", async () => {
  const buffered = await responseFor(
    { kind: "media", outcome: "transformed", buffer: Buffer.from("image-bytes"), contentType: "image/webp", headers: { "Content-Length": "11", ETag: '"x"' } },
    "w_100/photo.png",
  );
  assert.equal(buffered.headers.get("content-length"), null);
  assert.equal(buffered.headers.get("etag"), '"x"');

  const streamed = await responseFor(
    { kind: "media", outcome: "transformed", stream: stream(), contentType: "video/mp4", headers: { "Content-Length": "3" } },
    "clip.mp4",
  );
  assert.equal(streamed.headers.get("content-length"), "3");
});

// Stored originals come back untouched; without nosniff a file whose bytes are
// markup would run as a page on our origin.
test("every response is nosniff", async () => {
  for (const result of [
    { kind: "media", outcome: "transformed", stream: stream(), contentType: "model/gltf-binary", headers: {} },
    { kind: "media", outcome: "transformed", buffer: Buffer.from("x"), contentType: "image/webp", headers: {} },
  ]) {
    const response = await responseFor(result, "models/duck.glb");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  }
});

test("the content-type fallback uses the shared media table", async () => {
  for (const [file, type] of [
    ["models/duck.glb", "model/gltf-binary"],
    ["audio/sfx.wav", "audio/wav"],
    ["notes.xyz", "application/octet-stream"],
  ]) {
    const response = await responseFor({ kind: "media", outcome: "transformed", buffer: Buffer.from("?"), contentType: "", headers: {} }, file);
    assert.equal(response.headers.get("content-type"), type);
  }
});

test("an error result keeps its status instead of passing as a 200 body", async () => {
  const response = await responseFor(
    { kind: "error", status: 404, message: "File not found: a.png" },
    "w_100/a.png",
  );
  assert.equal(response.status, 404);
  assert.equal(await response.text(), "Processing failed: File not found: a.png");
});

test("respond() leaves the outcome where middleware after the route can read it", async () => {
  let seen: string | undefined = "unset";
  const app = new Hono();
  app.use("/*", async (c, next) => {
    await next();
    seen = transformOutcome(c);
  });
  app.get("/*", (c) =>
    respond(c, { kind: "media", buffer: Buffer.from("x"), contentType: "image/webp", headers: {}, outcome: "cache" }, "a.png"),
  );
  await app.request("/t/w_1/a.png");
  assert.equal(seen, "cache");
});

// A <video> only seeks into what it has not buffered yet through byte ranges.
test("a buffered body answers byte ranges", async () => {
  const result: TransformResult = {
    kind: "media",
    outcome: "cache",
    buffer: Buffer.from("0123456789"),
    contentType: "video/mp4",
    headers: { ETag: '"v1"', "Cache-Control": "public, max-age=31536000, immutable" },
  };
  const app = new Hono().get("/*", (c) => respond(c, result, "w_640/clip.mp4"));
  const get = (headers: Record<string, string> = {}) => app.request("/t/w_640/clip.mp4", { headers });

  const whole = await get();
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get("accept-ranges"), "bytes");
  assert.equal(await whole.text(), "0123456789");

  const part = await get({ Range: "bytes=2-5" });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 2-5/10");
  assert.equal(await part.text(), "2345");

  const tail = await get({ Range: "bytes=7-" });
  assert.equal(tail.status, 206);
  assert.equal(await tail.text(), "789");

  const past = await get({ Range: "bytes=10-" });
  assert.equal(past.status, 416);
  assert.equal(past.headers.get("content-range"), "bytes */10");
  assert.equal(past.headers.get("cache-control"), "no-store");

  const stale = await get({ Range: "bytes=2-5", "If-Range": '"old"' });
  assert.equal(stale.status, 200);
  assert.equal(await stale.text(), "0123456789");

  const fresh = await get({ Range: "bytes=2-5", "If-Range": '"v1"' });
  assert.equal(fresh.status, 206);
});
