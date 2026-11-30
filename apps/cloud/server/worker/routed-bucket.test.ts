// An external bucket seen through r2-storage.ts: originals land in the
// customer's bucket under their folder (keys translated both ways), copies
// happen server-side, ranges report the full size, and anything outside the
// tenant's originals (derivatives in cache/) never leaves R2.

import assert from "node:assert/strict";
import http from "node:http";
import * as r2 from "./r2-storage.js";
import { routedBucket } from "./routed-bucket.js";

const objects = new Map<string, { body: Buffer; type?: string }>();
const requests: string[] = [];
const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const [, , ...rest] = url.pathname.split("/");
  const key = rest.map(decodeURIComponent).join("/");
  const chunks: Buffer[] = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    requests.push(`${req.method} ${key}${req.headers["x-amz-copy-source"] ? " copy" : ""}`);
    assert.match(String(req.headers.authorization), /^AWS4-HMAC-SHA256 Credential=AKIATEST\//);
    if (req.method === "GET" && !key) {
      const prefix = url.searchParams.get("prefix") ?? "";
      const delimiter = url.searchParams.get("delimiter");
      const files: string[] = [];
      const prefixes = new Set<string>();
      for (const k of [...objects.keys()].sort()) {
        if (!k.startsWith(prefix)) continue;
        const cut = delimiter ? k.indexOf(delimiter, prefix.length) : -1;
        if (cut >= 0) prefixes.add(k.slice(0, cut + 1));
        else files.push(k);
      }
      res.end(
        `<ListBucketResult><IsTruncated>false</IsTruncated>${files
          .map((k) => `<Contents><Key>${k.replace(/&/g, "&amp;")}</Key><Size>${objects.get(k)!.body.length}</Size><LastModified>2026-11-27T00:00:00.000Z</LastModified><ETag>&quot;e&quot;</ETag></Contents>`)
          .join("")}${[...prefixes].map((p) => `<CommonPrefixes><Prefix>${p}</Prefix></CommonPrefixes>`).join("")}</ListBucketResult>`,
      );
      return;
    }
    if (req.method === "PUT") {
      const source = req.headers["x-amz-copy-source"];
      if (source) {
        const from = decodeURIComponent(String(source)).split("/").slice(2).join("/");
        objects.set(key, { ...objects.get(from)! });
      } else {
        objects.set(key, { body: Buffer.concat(chunks), type: req.headers["content-type"] });
      }
      return void res.end();
    }
    if (req.method === "DELETE") {
      objects.delete(key);
      res.statusCode = 204;
      return void res.end();
    }
    const object = objects.get(key);
    if (!object) {
      res.statusCode = 404;
      return void res.end();
    }
    res.setHeader("ETag", '"e"');
    if (object.type) res.setHeader("Content-Type", object.type);
    const range = req.headers.range?.match(/bytes=(\d+)-(\d+)/);
    if (range && req.method === "GET") {
      const [start, end] = [Number(range[1]), Number(range[2])];
      res.statusCode = 206;
      res.setHeader("Content-Range", `bytes ${start}-${end}/${object.body.length}`);
      return void res.end(object.body.subarray(start, end + 1));
    }
    res.setHeader("Content-Length", object.body.length);
    res.end(req.method === "HEAD" ? undefined : object.body);
  });
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address() as { port: number };

// Our R2 binding, for what must stay on it.
const r2Keys: string[] = [];
const ourR2 = {
  put: async (key: string) => void r2Keys.push(key),
  head: async () => null,
  get: async () => null,
  delete: async () => {},
  list: async () => ({ objects: [], delimitedPrefixes: [], truncated: false }),
} as unknown as R2Bucket;

const tenantRoot = "ugc/user_1/bucket_x";
const bucket = routedBucket(ourR2, tenantRoot, {
  endpoint: `http://127.0.0.1:${port}`,
  region: "auto",
  bucketName: "media",
  prefix: "site/",
  accessKeyId: "AKIATEST",
  secretAccessKey: "secret",
});

await r2.uploadOriginal(bucket, tenantRoot, "photos/a&b.jpg", new Blob(["0123456789"]), "image/jpeg");
await r2.createFolder(bucket, tenantRoot, "empty");
assert.deepEqual([...objects.keys()].sort(), ["site/empty/", "site/photos/a&b.jpg"]);
assert.equal(objects.get("site/photos/a&b.jpg")!.type, "image/jpeg");

assert.equal(await r2.existsOriginal(bucket, tenantRoot, "photos/a&b.jpg"), true);
assert.equal(await r2.existsOriginal(bucket, tenantRoot, "nope.jpg"), false);
assert.equal((await r2.getOriginalMetadata(bucket, tenantRoot, "photos/a&b.jpg"))?.size, 10);

const ranged = await r2.downloadOriginal(bucket, tenantRoot, "photos/a&b.jpg", {
  range: { offset: 2, length: 3 },
});
assert.equal(ranged?.size, 10, "a ranged read reports the whole object's size");
assert.equal(await new Response(ranged!.body).text(), "234");

const level = await r2.listLevel(bucket, tenantRoot, "");
assert.deepEqual(level.folders.map((f) => f.name).sort(), ["empty", "photos"]);
const inPhotos = await r2.listLevel(bucket, tenantRoot, "photos");
assert.deepEqual(inPhotos.files.map((f) => f.path ?? f.name), ["photos/a&b.jpg"]);

requests.length = 0;
await r2.copyOriginal(bucket, tenantRoot, "photos/a&b.jpg", "copy.jpg");
assert.ok(requests.includes("PUT site/copy.jpg copy"), "copied server-side");
assert.equal(objects.get("site/copy.jpg")!.body.toString(), "0123456789");

// Derivatives stay on R2.
await bucket.put("cache/abc.webp", "x");
assert.deepEqual(r2Keys, ["cache/abc.webp"]);
assert.ok(!objects.has("cache/abc.webp"));

await r2.deleteFolder(bucket, tenantRoot, "");
assert.equal(objects.size, 0);

// A bucket used at its root, already a self-hosted instance's: its cache/ and
// .openinary/ are neither listed, read, written nor deleted from here.
for (const key of ["photo.jpg", "cache/abc.webp", ".openinary/stats.json"]) {
  objects.set(key, { body: Buffer.from("x") });
}
const atRoot = routedBucket(ourR2, tenantRoot, {
  endpoint: `http://127.0.0.1:${port}`,
  region: "auto",
  bucketName: "media",
  prefix: "",
  accessKeyId: "AKIATEST",
  secretAccessKey: "secret",
});
const rootLevel = await r2.listLevel(atRoot, tenantRoot, "");
assert.deepEqual(rootLevel.folders, []);
assert.deepEqual(rootLevel.files.map((f) => f.name), ["photo.jpg"]);
assert.deepEqual((await r2.listOriginals(atRoot, tenantRoot)).length, 1);
assert.equal(await r2.existsOriginal(atRoot, tenantRoot, "cache/abc.webp"), false);
await assert.rejects(r2.uploadOriginal(atRoot, tenantRoot, "cache/new.jpg", new Blob(["y"]), "image/jpeg"));
await r2.deleteFolder(atRoot, tenantRoot, "");
assert.deepEqual([...objects.keys()].sort(), [".openinary/stats.json", "cache/abc.webp"]);

server.close();
console.log("routed-bucket ok");
