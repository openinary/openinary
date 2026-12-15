// The reload on files a deploy deleted: when it happens, and that it stops.
import assert from "node:assert/strict";
import vm from "node:vm";

import { reloadOnStaleFiles } from "../lib/stale-files.ts";

/** One load of a page where `failed` didn't arrive: how long it waits to reload, null if it doesn't. */
function load(store, failed, { now = 1e6, early = false, onLine = true, storage = true } = {}) {
  let wait = null;
  let onError;
  vm.runInNewContext(reloadOnStaleFiles, {
    JSON,
    Date: { now: () => now },
    navigator: { onLine },
    location: { reload() {} },
    setTimeout: (_, ms) => (wait = ms),
    performance: { getEntriesByType: () => (early ? [{ name: failed.src, responseStatus: 404 }] : []) },
    sessionStorage: storage ? { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v) } : undefined,
    addEventListener: (_, f) => (onError = f),
  });
  if (!early) onError({ target: failed });
  return wait;
}
const chunk = { tagName: "SCRIPT", src: "https://openinary.dev/_next/static/chunks/2995-3f.js" };

const store = {};
assert.deepEqual([0, 1, 2, 3].map(() => load(store, chunk)), [0, 3000, 10000, null], "three tries, then it stops");
assert.equal(load(store, chunk, { now: 2e6 }), 0, "a later deploy starts over");
assert.equal(load({}, chunk, { early: true }), 0, "a file that failed before the script ran");
assert.equal(load({}, { tagName: "LINK", rel: "stylesheet", href: "https://openinary.dev/_next/static/css/a.css" }), 0);
assert.equal(load({}, { tagName: "SCRIPT", src: "https://counterscale.example/tracker.js" }), null, "someone else's script");
assert.equal(load({}, { tagName: "IMG", src: "https://openinary.dev/_next/static/media/a.png" }), null);
assert.equal(load({}, chunk, { onLine: false }), null, "no network");
assert.equal(load({}, chunk, { storage: false }), null, "no storage, no loop");

console.log("stale-files-check: ok");
