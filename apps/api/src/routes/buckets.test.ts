import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

// A bucket connected from the dashboard, end to end against a fake S3: the
// probe, what the API shows of it (never the secret), what the database
// keeps (never the secret either), and its media under /b/{id}.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openinary-buckets-"));
process.env.DB_PATH = path.join(dir, "auth.db");
process.env.BETTER_AUTH_SECRET = "x".repeat(32);
for (const name of ["STORAGE_BUCKET_NAME", "STORAGE_ACCESS_KEY_ID", "STORAGE_SECRET_ACCESS_KEY"]) {
  delete process.env[name];
}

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

const SECRET = "super-secret-key-1234567890";

test("a dashboard bucket is checked, stored encrypted and served under /b/{id}", async () => {
  const s3 = await fakeS3();
  const { getAuth } = await import("shared/auth");
  const { getDb } = await import("shared");
  const { default: app } = await import("../index");

  const auth = getAuth();
  const { user } = await auth.api.signUpEmail({
    body: { email: "admin@example.com", password: "Passw0rd!", name: "Admin" },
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
    accessKeyId: "AKIAEXAMPLE9876",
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
  const row = getDb().prepare("SELECT * FROM storage_bucket").get() as { secret_enc: string };
  assert.ok(!JSON.stringify(row).includes(SECRET));
  assert.match(row.secret_enc, /^v1\./);

  // Its media answer under /b/{id}, request bodies included.
  s3.requests.length = 0;
  const form = new FormData();
  form.set("folder", "albums");
  const folder = await app.request(`/b/${bucket.id}/upload/createfolder`, {
    method: "POST",
    headers: { Authorization: headers.Authorization },
    body: form,
  });
  assert.equal(folder.status, 201, await folder.clone().text());
  assert.ok(s3.requests.some((r) => r.startsWith("PUT /media/site/albums/")));

  assert.equal((await app.request("/b/nope/storage", { headers })).status, 404);
  // Instance routes answer under a bucket's prefix too.
  assert.equal((await app.request(`/b/${bucket.id}/buckets`, { headers })).status, 200);

  // A rename keeps the connection; disconnecting leaves the bucket's files alone.
  const renamed = await app.request(`/buckets/${bucket.id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ name: "Photos" }),
  });
  assert.equal((await renamed.json()).bucket.name, "Photos");

  s3.requests.length = 0;
  assert.equal((await app.request(`/buckets/${bucket.id}`, { method: "DELETE", headers })).status, 200);
  assert.equal(s3.requests.length, 0);
  assert.equal((await app.request(`/b/${bucket.id}/storage`, { headers })).status, 404);

  s3.close();
});

test("a sealed secret only opens for its own bucket", async () => {
  const { encryptSecret, decryptSecret } = await import("../config/bucket-secrets");
  const sealed = encryptSecret(SECRET, "bucket-a");
  assert.equal(decryptSecret(sealed, "bucket-a"), SECRET);
  assert.throws(() => decryptSecret(sealed, "bucket-b"));
  const [v, iv, tag, data] = sealed.split(".");
  const flipped = Buffer.from(data, "base64url");
  flipped[0] ^= 1;
  assert.throws(() => decryptSecret([v, iv, tag, flipped.toString("base64url")].join("."), "bucket-a"));
  assert.throws(() => decryptSecret([v, iv, tag.slice(0, 8), data].join("."), "bucket-a"));
});
