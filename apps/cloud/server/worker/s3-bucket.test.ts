// An external bucket's listing, parsed from the provider's XML: keys in
// order, entities decoded, and a malformed tail ignored rather than read as
// another object.

import assert from "node:assert/strict";
import { S3Bucket } from "./s3-bucket.js";

const xml =
  "<ListBucketResult><Contents><Key>a.jpg</Key><Size>3</Size></Contents>" +
  "<Contents><Key>b/c &amp; d.png</Key><Size>5</Size></Contents>" +
  "<CommonPrefixes><Prefix>b/</Prefix></CommonPrefixes>" +
  "<IsTruncated>true</IsTruncated><NextContinuationToken>next</NextContinuationToken>" +
  "<Contents><Key>broken.jpg</ListBucketResult>";
globalThis.fetch = (async () => new Response(xml)) as unknown as typeof fetch;

const bucket = new S3Bucket({
  endpoint: "https://s3.example.com",
  region: "auto",
  bucketName: "b",
  prefix: "",
  accessKeyId: "k",
  secretAccessKey: "s",
});
const page = await bucket.list();
assert.deepEqual(
  page.objects.map((o) => [o.key, o.size]),
  [
    ["a.jpg", 3],
    ["b/c & d.png", 5],
  ],
);
assert.deepEqual(page.delimitedPrefixes, ["b/"]);
assert.equal(page.truncated, true);
assert.equal(page.cursor, "next");

console.log("s3-bucket: ok");
