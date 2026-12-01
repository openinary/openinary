import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import http from "node:http";
import { describe, test } from "node:test";
import type { Dialect } from "shared";
import { testDialects, useTestDatabase } from "shared/testing";

// A bucket connected from the dashboard, end to end against a fake S3: the
// probe, what the API shows of it (never the secret), what the database
// keeps (never the secret either), and its media under /b/{id}. Run from
// buckets.test.ts (SQLite) and buckets.postgres.test.ts: the app's database
// is one per process, so one dialect per test file.

/** Just enough S3: writes and deletes succeed, listings are empty. Records every request. */
function fakeS3(): Promise<{ url: string; requests: string[]; close: () => void }> {
  const requests: string[] = [];
  const server = http.createServer((req, res) => {
    requests.push(`${req.method} ${req.url}`);
    req.resume();
    req.on("end", () => {
      if (req.method === "GET") {
        res.setHeader("Content-Type", "application/xml");
        res.end(
          '<?xml version="1.0"?><ListBucketResult><Name>media</Name><KeyCount>0</KeyCount><IsTruncated>false</IsTruncated></ListBucketResult>',
        );
      } else {
        // HEAD: nothing exists yet.
        res.statusCode = { DELETE: 204, HEAD: 404 }[req.method ?? ""] ?? 200;
        res.end();
      }
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      resolve({
        url: `http://127.0.0.1:${port}`,
        requests,
        // The S3 client keeps connections alive: close them too.
        close: () => {
          server.closeAllConnections();
          server.close();
        },
      });
    }),
  );
}

// Generated per run: a throwaway credential for a fake S3, never a real one.
const SECRET = `test-secret-${randomUUID()}`;

export function bucketsSuite(dialect: Dialect) {
  const { skip } = testDialects().find((d) => d.name === dialect)!;
  describe(`buckets (${dialect})`, { skip }, () => {
    test("a dashboard bucket is checked, stored encrypted and served under /b/{id}", async (t) => {
      await useTestDatabase(dialect);
      process.env.BETTER_AUTH_SECRET = "x".repeat(32);
      process.env.API_SECRET = "s".repeat(32);
      for (const name of ["STORAGE_BUCKET_NAME", "STORAGE_ACCESS_KEY_ID", "STORAGE_SECRET_ACCESS_KEY"]) {
        delete process.env[name];
      }
      const s3 = await fakeS3();
      // Closed however the test ends: an open server keeps node --test waiting.
      t.after(s3.close);
      const { getAuth } = await import("shared/auth");
      const { getDatabase } = await import("shared");
      const { default: app } = await import("../index");

      const auth = await getAuth();
      // Generated per run: a throwaway account, never a real credential.
      const { user } = await auth.api.signUpEmail({
        body: { email: "admin@example.com", password: `T1!${randomUUID()}`, name: "Admin" },
      });
      const { key } = await auth.api.createApiKey({ body: { userId: user.id } });
      const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
      const connection = {
        name: "Media",
        provider: "other",
        endpoint: s3.url,
        region: "auto",
        bucketName: "media",
        prefix: "site",
        accessKeyId: "test-access-key-9876",
        secretAccessKey: SECRET,
      };

      // Invalid input never reaches the provider.
      const bad = await app.request("/buckets", {
        method: "POST",
        headers,
        body: JSON.stringify({ ...connection, endpoint: "file:///etc/passwd" }),
      });
      assert.equal(bad.status, 400);
      assert.equal(s3.requests.length, 0);

      // Credentials that can't write are refused and not saved.
      const unreachable = await app.request("/buckets", {
        method: "POST",
        headers,
        body: JSON.stringify({ ...connection, endpoint: "http://127.0.0.1:1" }),
      });
      assert.equal(unreachable.status, 422);

      const created = await app.request("/buckets", {
        method: "POST",
        headers,
        body: JSON.stringify(connection),
      });
      assert.equal(created.status, 201);
      const { bucket } = await created.json();
      // The probe wrote, listed and removed its object under the folder.
      assert.deepEqual(
        s3.requests.map((r) => r.split("?")[0]),
        ["PUT /media/site/.openinary-check", "GET /media/", "DELETE /media/site/.openinary-check"],
      );

      // The secret is in neither the API nor the database.
      const listed = await (await app.request("/buckets", { headers })).text();
      assert.ok(!listed.includes(SECRET));
      assert.ok(listed.includes("…9876"));
      const row = await (await getDatabase()).selectFrom("storage_bucket").selectAll().executeTakeFirstOrThrow();
      assert.ok(!JSON.stringify(row).includes(SECRET));
      assert.match(row.secret_enc, /^v1\./);

      // One key, one bucket. The admin's key predates buckets: it is the default
      // bucket's, so this bucket's routes refuse it.
      const createKey = async (bucketId?: string) => {
        const res = await app.request("/api-keys/create", {
          method: "POST",
          headers,
          body: JSON.stringify({ name: "scoped", bucketId }),
        });
        assert.equal(res.status, 200, await res.clone().text());
        return (await res.json()).apiKey.key as string;
      };
      const pinned = { Authorization: `Bearer ${await createKey(bucket.id)}` };
      const toDefault = { Authorization: `Bearer ${await createKey()}` };
      const albums = () => {
        const f = new FormData();
        f.set("folder", "albums");
        return f;
      };
      const refused = await app.request(`/b/${bucket.id}/upload/createfolder`, {
        method: "POST",
        headers: { Authorization: headers.Authorization },
        body: albums(),
      });
      assert.equal(refused.status, 403);

      // Its media answer under /b/{id} for its own keys, request bodies included.
      s3.requests.length = 0;
      const folder = await app.request(`/b/${bucket.id}/upload/createfolder`, {
        method: "POST",
        headers: pinned,
        body: albums(),
      });
      assert.equal(folder.status, 201, await folder.clone().text());
      assert.ok(s3.requests.some((r) => r.startsWith("PUT /media/site/albums/")));

      assert.equal((await app.request("/b/nope/storage", { headers })).status, 404);
      // Instance routes answer under a bucket's prefix too.
      assert.equal((await app.request(`/b/${bucket.id}/buckets`, { headers })).status, 200);

      // A key's root routes are its bucket's, whatever the default; a key made
      // without a bucket is the default bucket's.
      const unknown = await app.request("/api-keys/create", {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "x", bucketId: "nope" }),
      });
      assert.equal(unknown.status, 400);
      const keys = (await (await app.request("/api-keys/list", { headers })).json()).keys;
      assert.ok(keys.some((k: { bucketId: string }) => k.bucketId === bucket.id));
      // Every key has one bucket: the old ones and those made without one are the default's.
      assert.ok(keys.every((k: { bucketId: string }) => k.bucketId === bucket.id || k.bucketId === "default"));

      s3.requests.length = 0;
      const rootForm = new FormData();
      rootForm.set("folder", "via-root");
      const viaRoot = await app.request("/upload/createfolder", { method: "POST", headers: pinned, body: rootForm });
      assert.equal(viaRoot.status, 201, await viaRoot.clone().text());
      assert.ok(s3.requests.some((r) => r.startsWith("PUT /media/site/via-root/")), "landed in the key's bucket");
      assert.equal((await app.request(`/b/${bucket.id}/storage`, { headers: toDefault })).status, 403);

      // A presigned upload minted for the bucket and posted to the root /upload,
      // where uploaders send it, reaches that bucket; it can't be replayed on another.
      const sign = await (
        await app.request("/upload/sign", { method: "POST", headers: pinned, body: JSON.stringify({}) })
      ).json();
      assert.match(sign.signature, new RegExp(`^b\\.${bucket.id}\\.`));
      const png = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      );
      const presignedForm = () => {
        const f = new FormData();
        f.set("signature", sign.signature);
        f.set("expires", String(sign.expires));
        f.set("folder", "");
        f.set("files", new Blob([png], { type: "image/png" }), "dot.png");
        return f;
      };
      s3.requests.length = 0;
      const presigned = await app.request("/upload", { method: "POST", body: presignedForm() });
      assert.equal(presigned.status, 200, await presigned.clone().text());
      assert.ok(s3.requests.some((r) => r.startsWith("PUT /media/site/dot")), "presigned upload reached the bucket");
      const plain = await (
        await app.request("/upload/sign", { method: "POST", headers: toDefault, body: JSON.stringify({}) })
      ).json();
      assert.doesNotMatch(plain.signature, /^b\./);
      const replay = new FormData();
      replay.set("signature", plain.signature);
      replay.set("expires", String(plain.expires));
      replay.set("folder", "");
      replay.set("files", new Blob([png], { type: "image/png" }), "dot.png");
      assert.equal((await app.request(`/b/${bucket.id}/upload`, { method: "POST", body: replay })).status, 401);

      // A rename keeps the connection; disconnecting leaves the bucket's files alone.
      const renamed = await app.request(`/buckets/${bucket.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ name: "Photos" }),
      });
      assert.equal((await renamed.json()).bucket.name, "Photos");

      s3.requests.length = 0;
      assert.equal((await app.request(`/buckets/${bucket.id}`, { method: "DELETE", headers })).status, 200);
      // Nothing deleted (the upload above's deferred stats read or write may still land here).
      assert.deepEqual(
        s3.requests.filter((r) => !r.startsWith("HEAD ") && !r.startsWith("GET ") && !r.includes("/.openinary/stats.json")),
        [],
      );
      assert.equal((await app.request(`/b/${bucket.id}/storage`, { headers })).status, 404);
      // Its keys went with it; the others stay.
      const left = (await (await app.request("/api-keys/list", { headers })).json()).keys;
      assert.ok(!left.some((k: { bucketId: string | null }) => k.bucketId === bucket.id));
      assert.ok(left.some((k: { bucketId: string | null }) => k.bucketId === "default"));

    });
  });
}
