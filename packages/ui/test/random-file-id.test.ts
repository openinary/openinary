import assert from "node:assert/strict";
import { test } from "node:test";
import { randomFileId } from "../src/file-uploader/use-file-upload";

test("randomFileId: 12 url-safe chars, different each call", () => {
  const ids = new Set(Array.from({ length: 200 }, randomFileId));
  assert.equal(ids.size, 200);
  for (const id of ids) assert.match(id, /^[0-9a-z]{12}$/);
});
