import { test } from "node:test";
import assert from "node:assert/strict";
import { checkEndpoint, parseBucketConnection } from "./external-bucket";

const connection = {
  name: "Media",
  provider: "other",
  endpoint: "http://minio.lan:9000",
  bucketName: "media",
  accessKeyId: "AKIA",
  secretAccessKey: " secret ",
};

test("self-hosted accepts its own MinIO over http; the Cloud refuses it", () => {
  assert.deepEqual(parseBucketConnection(connection, "any-http"), {
    name: "Media",
    provider: "other",
    endpoint: "http://minio.lan:9000",
    region: "auto",
    bucketName: "media",
    prefix: "",
    accessKeyId: "AKIA",
    secretAccessKey: " secret ",
  });
  assert.deepEqual(parseBucketConnection(connection, "public-https"), {
    error: "The endpoint must use https",
  });
});

test("the Cloud only takes a public https host", () => {
  assert.deepEqual(checkEndpoint("https://s3.eu-central-1.wasabisys.com/", "public-https"), {
    endpoint: "https://s3.eu-central-1.wasabisys.com",
  });
  for (const bad of [
    "http://s3.example.com",
    "https://127.0.0.1",
    "https://[::1]",
    "https://localhost",
    "https://minio",
    "https://metadata.google.internal",
    "https://user:pass@s3.example.com",
    "https://s3.example.com/bucket",
    "file:///etc/passwd",
  ]) {
    assert.ok("error" in checkEndpoint(bad, "public-https"), bad);
  }
  for (const bad of ["file:///etc/passwd", "https://user:pass@s3.example.com", "not a url"]) {
    assert.deepEqual(checkEndpoint(bad, "any-http"), {
      error: "The endpoint must be an http(s) URL",
    });
  }
});

test("fields are refused with the sentence the form shows", () => {
  const cases: [Record<string, unknown>, string][] = [
    [{ name: " " }, "Give the bucket a name"],
    [{ provider: "dropbox" }, "Unknown provider"],
    [{ region: "EU West" }, "Invalid region"],
    [{ bucketName: "-x" }, "Invalid bucket name"],
    [{ prefix: "a/../b" }, "Invalid folder"],
    [{ accessKeyId: "a b" }, "Invalid access key"],
    [{ secretAccessKey: "   " }, "Invalid secret key"],
    [{ endpoint: "" }, "This provider needs an endpoint"],
  ];
  for (const [change, error] of cases) {
    assert.deepEqual(parseBucketConnection({ ...connection, ...change }, "any-http"), { error });
  }
  const aws = parseBucketConnection({ ...connection, provider: "aws", endpoint: null }, "public-https");
  assert.equal("error" in aws ? aws.error : aws.endpoint, null);
});
