import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { enginePathsIn } from "@openinary/core";
import { Hono } from "hono";
import { serve } from "@hono/node-server";

/**
 * A client that drops a streamed response must cancel the stream, or the S3
 * body under it keeps its socket checked out of the pool for good (#284).
 * Both cases leaked on @hono/node-server 1.x.
 */
function streamThatTracksCancel() {
  let cancelled!: () => void;
  const wasCancelled = new Promise<void>((resolve) => (cancelled = resolve));
  const chunk = new Uint8Array(64 * 1024);
  const stream = new ReadableStream<Uint8Array>({
    pull: (controller) => controller.enqueue(chunk), // endless, like a big original
    cancel: () => cancelled(),
  });
  return { stream, wasCancelled };
}

const within = (p: Promise<void>, ms = 2000) =>
  Promise.race([
    p.then(() => true),
    new Promise<boolean>((r) => setTimeout(() => r(false), ms)),
  ]);

async function withServer(app: Hono, run: (port: number) => Promise<void>) {
  const server = serve({ fetch: app.fetch, port: 0 });
  await new Promise<void>((r) => server.once("listening", () => r()));
  try {
    await run((server.address() as AddressInfo).port);
  } finally {
    server.close();
  }
}

test("a client that disconnects mid-download cancels the stream", async () => {
  const { stream, wasCancelled } = streamThatTracksCancel();
  const app = new Hono().get("/", (c) => c.body(stream));
  await withServer(app, async (port) => {
    // Read nothing, so the server blocks on backpressure, then drop the socket.
    const req = request({ port, path: "/" }, (res) => {
      res.pause();
      setTimeout(() => req.destroy(), 200);
    });
    req.on("error", () => {});
    req.end();
    assert.ok(await within(wasCancelled), "stream was never cancelled");
  });
});

test("a client that disconnects before the response starts cancels the stream", async () => {
  const { stream, wasCancelled } = streamThatTracksCancel();
  let dropped!: () => void;
  const clientGone = new Promise<void>((r) => (dropped = r));
  const app = new Hono().get("/", async (c) => {
    await clientGone; // still waiting on S3 GetObject when the client leaves
    await new Promise((r) => setTimeout(r, 100));
    return c.body(stream);
  });
  await withServer(app, async (port) => {
    const req = request({ port, path: "/" });
    req.on("error", () => {});
    req.end();
    setTimeout(() => {
      req.destroy();
      dropped();
    }, 100);
    assert.ok(await within(wasCancelled), "stream was never cancelled");
  });
});

test("HEAD on an original cancels the stream it never sends", async () => {
  const { createMediaApp } = await import("./media-app");
  const { stream, wasCancelled } = streamThatTracksCancel();
  const app = createMediaApp({
    storage: {
      existsOriginal: async () => true,
      downloadOriginalStream: async () => ({ stream, contentLength: 1234 }),
    },
    queue: {},
    paths: enginePathsIn(tmpdir()),
  } as any);
  await withServer(app, async (port) => {
    const res = await fetch(`http://127.0.0.1:${port}/t/clip.mp4`, { method: "HEAD" });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-length"), "1234");
    assert.ok(await within(wasCancelled), "stream was never cancelled");
  });
});
