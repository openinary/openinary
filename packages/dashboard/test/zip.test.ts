import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { crc32, zipStore } from "../src/v31/assets/zip";

test("crc32 matches the standard check value", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("zipStore writes an archive a zip reader accepts (names, CRCs, contents)", async () => {
  const enc = new TextEncoder();
  const blob = zipStore([
    { name: "a.txt", data: enc.encode("hello") },
    { name: "dossier/été.txt", data: enc.encode("bonjour") },
  ]);
  const dir = mkdtempSync(join(tmpdir(), "zip-test-"));
  const file = join(dir, "out.zip");
  writeFileSync(file, new Uint8Array(await blob.arrayBuffer()));
  // Python's zipfile honours the UTF-8 name flag (macOS unzip does not) and checks every CRC.
  const out = execFileSync("python3", [
    "-c",
    "import json,sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps({n:z.read(n).decode() for n in z.namelist()}))",
    file,
  ]).toString();
  assert.deepEqual(JSON.parse(out), { "a.txt": "hello", "dossier/été.txt": "bonjour" });
});
