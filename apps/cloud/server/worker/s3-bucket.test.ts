import assert from "node:assert/strict";
import { test } from "node:test";
import { allBlocks, tag } from "./s3-bucket.js";

test("S3 XML tags are read in order, a missing or unclosed one is undefined", () => {
  const xml =
    "<R><Contents><Key>a.jpg</Key></Contents><Contents><Key>b/c.png</Key></Contents>" +
    "<IsTruncated>false</IsTruncated><Broken>x</R>";
  assert.deepEqual(
    allBlocks(xml, "Contents").map((b) => tag(b, "Key")),
    ["a.jpg", "b/c.png"],
  );
  assert.equal(tag(xml, "IsTruncated"), "false");
  assert.equal(tag(xml, "Missing"), undefined);
  assert.equal(tag(xml, "Broken"), undefined);
  assert.equal(tag("<Key></Key>", "Key"), "");
});
