import { test } from "node:test";
import assert from "node:assert/strict";
import { CloudStorage, UPLOAD_RETRY } from "./cloud-storage";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { StorageConfig } from "../../types";
import type { BucketStats } from "./stats-tracker";
import type { S3Sender } from "./s3-client";

const CONFIG: StorageConfig = { region: "auto", accessKeyId: "k", secretAccessKey: "s", bucketName: "b" };
const kind = (command: any) => command.constructor.name;
const notFound = () =>
  Object.assign(new Error("NotFound"), { name: "NotFound", $metadata: { httpStatusCode: 404 } });

/** A CloudStorage over a fake S3 that answers every command with `send`. */
const storageOn = (send: (command: any) => Promise<any>, overrides: Partial<StorageConfig> = {}) =>
  new CloudStorage({ ...CONFIG, ...overrides }, undefined, { send } as unknown as S3Sender);

const storageWith = (exists: () => boolean) =>
  storageOn(async (command) => {
    if (kind(command) === "HeadObjectCommand" && !exists()) throw notFound();
    return {};
  });

// Existence answers are memoized per instance. Deleting or replacing a file
// has to drop the memo for its derivatives, or a deleted file's transform
// keeps answering "exists" until the TTL runs out.
test("invalidateAllCacheEntries forgets an original's derivatives, and only those", async () => {
  let present = true;
  const storage = storageWith(() => present);
  assert.equal(await storage.exists("photos/cat.jpg", { width: 100 }), true);
  assert.equal(await storage.exists("photos/catalog.jpg", { width: 100 }), true);

  present = false;
  storage.invalidateAllCacheEntries("photos/cat.jpg");

  assert.equal(await storage.exists("photos/cat.jpg", { width: 100 }), false);
  assert.equal(await storage.exists("photos/catalog.jpg", { width: 100 }), true, "still memoized");
});

test("derivative keys come from the injected keyFor", async () => {
  const keys: string[] = [];
  const storage = storageOn(
    async (command) => {
      keys.push(command.input.Key);
      throw notFound();
    },
    { keyFor: (path, params) => `cache/${path}:${JSON.stringify(params)}` },
  );
  await storage.exists("a.jpg", { width: 1 });
  assert.deepEqual(keys, ['cache/a.jpg:{"width":1}']);
});

// A transient S3 error used to come back as false, which the transform
// pipeline treats as a missing original: a 404 and forgotten derivatives.
test("existsOriginal is false only on a 404; other storage errors throw", async () => {
  const throttled = Object.assign(new Error("SlowDown"), { $metadata: { httpStatusCode: 503 } });
  let error: Error = notFound();
  const storage = storageOn(async () => {
    throw error;
  });

  assert.equal(await storage.existsOriginal("gone.jpg"), false);
  error = throttled;
  await assert.rejects(storage.existsOriginal("flaky.jpg"), /SlowDown/);
});

// #184: deleting one asset HEADs every cached object. Serially, a big cache
// pushed single-asset deletion past client timeouts.
// The stats file is absent, so these tests only see the cache's own traffic.
const cacheBucket = (send: (command: any) => Promise<any>) =>
  storageOn(async (command) => {
    if (command.input.Key?.startsWith(".openinary/")) throw notFound();
    return send(command);
  });
const listing = (n: number) => ({
  Contents: Array.from({ length: n }, (_, i) => ({ Key: `cache/${i}.jpg`, Size: 1 })),
  IsTruncated: false,
});

test("asset cache cleanup reads metadata concurrently, bounded, and deletes only that asset's derivatives", async () => {
  let active = 0;
  let peak = 0;
  const deleted: string[] = [];
  const storage = cacheBucket(async (command) => {
    if (kind(command) === "ListObjectsV2Command") return listing(40);
    if (kind(command) === "HeadObjectCommand") {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setImmediate(r));
      active--;
      const mine = command.input.Key === "cache/7.jpg";
      return { ContentLength: 1, Metadata: { "x-original-path": mine ? "a.jpg" : "b.jpg" } };
    }
    if (kind(command) === "DeleteObjectsCommand") {
      deleted.push(...command.input.Delete.Objects.map((o: any) => o.Key));
      return {};
    }
    return {};
  });
  assert.equal(await storage.deleteAllCachedTransformations("a.jpg"), 1);
  assert.deepEqual(deleted, ["cache/7.jpg"]);
  assert.ok(peak > 1 && peak <= 16, `peak ${peak}`);
});

test("asset cache cleanup fails on a metadata error instead of reporting success", async () => {
  let deletes = 0;
  const storage = cacheBucket(async (command) => {
    if (kind(command) === "ListObjectsV2Command") return listing(3);
    if (kind(command) === "HeadObjectCommand") {
      if (command.input.Key === "cache/1.jpg")
        throw Object.assign(new Error("SlowDown"), { $metadata: { httpStatusCode: 503 } });
      throw Object.assign(new Error("NotFound"), { name: "NotFound", $metadata: { httpStatusCode: 404 } });
    }
    if (kind(command) === "DeleteObjectsCommand") deletes++;
    return {};
  });
  await assert.rejects(storage.deleteAllCachedTransformations("a.jpg"), /SlowDown/);
  assert.equal(deletes, 0);
});

test("a partially failed bulk delete is an error, not a success", async () => {
  const storage = cacheBucket(async (command) => {
    if (kind(command) === "ListObjectsV2Command") return listing(2);
    if (kind(command) === "DeleteObjectsCommand")
      return { Errors: [{ Key: "cache/1.jpg", Code: "AccessDenied" }] };
    return {};
  });
  await assert.rejects(storage.clearAllCache(), /cache\/1\.jpg: AccessDenied/);
});


const sampleStats: BucketStats = {
  storage: { size: 100, fileCount: 2 },
  cache: { size: 20, fileCount: 1 },
  updatedAt: "2026-01-01T00:00:00.000Z",
};

test("local stats persist across storage instances without S3 stats operations", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "openinary-stats-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const statsPath = join(dir, "nested", "stats.json");
  const local = (overrides: Partial<StorageConfig> = {}) =>
    storageOn(async (command) => assert.fail(`unexpected S3 ${kind(command)}`), {
      region: "us-east-1",
      statsPath,
      ...overrides,
    });

  const storage = local();
  assert.equal(await storage.loadPersistedStats(), null);
  await storage.persistStats(sampleStats);
  assert.deepEqual(await local().loadPersistedStats(), sampleStats);
  assert.equal(JSON.parse(await readFile(statsPath, "utf8")).storage.size, 100);

  const updated = { ...sampleStats, storage: { size: 200, fileCount: 3 } };
  await Promise.all([storage.persistStats(sampleStats), storage.persistStats(updated)]);
  assert.deepEqual(await local().loadPersistedStats(), updated);

  assert.equal(await local({ bucketName: "other" }).loadPersistedStats(), null);
  assert.equal(await local({ endpoint: "https://example.com" }).loadPersistedStats(), null);
  assert.equal(await local({ region: "us-west-2" }).loadPersistedStats(), null);
  assert.equal(await local({ prefix: "" }).loadPersistedStats(), null);
  assert.deepEqual(await local({ prefix: "public/" }).loadPersistedStats(), updated);

  await writeFile(statsPath, "{broken");
  assert.equal(await storage.loadPersistedStats(), null);
  await storage.persistStats(sampleStats);
  assert.deepEqual(await storage.loadPersistedStats(), sampleStats);
});

test("S3 stats persistence remains the default", async () => {
  let persisted: Buffer | undefined;
  const storage = storageOn(async (command) => {
    assert.equal(command.input.Key, ".openinary/stats.json");
    switch (kind(command)) {
      case "HeadObjectCommand":
        if (!persisted) throw notFound();
        return {};
      case "GetObjectCommand":
        return { Body: { transformToWebStream: () => new Blob([persisted!]).stream() } };
      case "PutObjectCommand":
        assert.equal(command.input.ContentType, "application/json");
        persisted = Buffer.from(command.input.Body);
        return {};
    }
    assert.fail(`unexpected S3 ${kind(command)}`);
  }, { region: "us-east-1" });
  assert.equal(await storage.loadPersistedStats(), null);
  await storage.persistStats(sampleStats);
  assert.deepEqual(await storage.loadPersistedStats(), sampleStats);
});

test("uploadFile streams a derivative from disk with its length", async () => {
  const dir = await mkdtemp(join(tmpdir(), "upload-file-"));
  try {
    const file = join(dir, "encoded.mp4");
    await writeFile(file, "encoded video");
    const puts: any[] = [];
    const storage = storageOn(async (command) => {
      if (kind(command) === "PutObjectCommand") puts.push(command.input);
      return {};
    });
    await storage.uploadFile("clips/a.mp4", { width: 64 }, file, "video/mp4");
    assert.equal(puts.length, 1);
    assert.equal(puts[0].ContentLength, 13);
    assert.equal(puts[0].ContentType, "video/mp4");
    assert.ok(!Buffer.isBuffer(puts[0].Body), "body is a stream, not a buffer");
    let body = "";
    for await (const chunk of puts[0].Body) body += chunk;
    assert.equal(body, "encoded video");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// A consumed stream cannot be resent by the SDK, so uploadFile retries a
// transient failure itself, with a fresh stream read from the start.
test("uploadFile retries a transient failure with a fresh stream", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "upload-file-"));
  const saved = { ...UPLOAD_RETRY };
  UPLOAD_RETRY.baseDelayMs = 1;
  t.after(async () => {
    Object.assign(UPLOAD_RETRY, saved);
    await rm(dir, { recursive: true, force: true });
  });
  const file = join(dir, "encoded.mp4");
  await writeFile(file, "encoded video");
  const bodies: string[] = [];
  const storage = storageOn(async (command) => {
    if (kind(command) !== "PutObjectCommand") return {};
    let body = "";
    for await (const chunk of command.input.Body) body += chunk;
    bodies.push(body);
    if (bodies.length === 1) throw Object.assign(new Error("socket hang up"), { code: "ECONNRESET" });
    if (bodies.length === 2) {
      throw Object.assign(new Error("InternalError"), { $metadata: { httpStatusCode: 503 } });
    }
    return {};
  });
  await storage.uploadFile("clips/a.mp4", { width: 64 }, file, "video/mp4");
  assert.deepEqual(bodies, ["encoded video", "encoded video", "encoded video"]);
});

test("uploadFile gives up after its attempts, and at once on a client error", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "upload-file-"));
  const saved = { ...UPLOAD_RETRY };
  UPLOAD_RETRY.baseDelayMs = 1;
  t.after(async () => {
    Object.assign(UPLOAD_RETRY, saved);
    await rm(dir, { recursive: true, force: true });
  });
  const file = join(dir, "encoded.mp4");
  await writeFile(file, "encoded video");

  let puts = 0;
  const failing = (error: Error) => storageOn(async (command) => {
    if (kind(command) === "PutObjectCommand") {
      puts++;
      throw error;
    }
    return {};
  });
  const unavailable = Object.assign(new Error("ServiceUnavailable"), { $metadata: { httpStatusCode: 503 } });
  await assert.rejects(failing(unavailable).uploadFile("clips/a.mp4", {}, file, "video/mp4"), unavailable);
  assert.equal(puts, UPLOAD_RETRY.attempts);

  puts = 0;
  const denied = Object.assign(new Error("AccessDenied"), { $metadata: { httpStatusCode: 403 } });
  await assert.rejects(failing(denied).uploadFile("clips/a.mp4", {}, file, "video/mp4"), denied);
  assert.equal(puts, 1);
});
