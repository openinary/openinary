// A comma inside a name must not split it: the dashboard sends each path
// encodeURIComponent'd (a name's comma as %2C) joined by bare commas.

import assert from "node:assert/strict";
import { parseList, rawQuery } from "./params.js";

const paths = ["ТЕД ЛАССО — 720,.mp4", "a b/c+d.png"];
const url = `https://cdn.test/storage/thumbnails-missing?x=1&paths=${paths.map(encodeURIComponent).join(",")}`;
assert.deepEqual(parseList(rawQuery(url, "paths"), 10), paths);
assert.equal(rawQuery(url, "nope"), undefined);
assert.deepEqual(parseList(" a , ,b ", 10), ["a", "b"]);
assert.equal(parseList("a,b,c", 2), "Too many paths (max 2)");
assert.equal(parseList("%E0%A4%A", 10), "Invalid path");
console.log("params ok");
