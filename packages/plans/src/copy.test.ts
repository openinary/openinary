// The marketing site and the docs read every plan figure from this catalog.
// A figure typed into their sources by hand drifts the day the catalog
// changes (docs cloud/overview once said 5 buckets on Pay as you go while
// this file said 100), so this fails on any.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { FEATURES, formatAmount, PLANS, UPGRADE_PLAN } from "./index.ts";

const root = new URL("../../../", import.meta.url).pathname;
const SOURCES = [
  { dir: "apps/marketing/app", ext: /\.tsx?$/ },
  { dir: "apps/marketing/components", ext: /\.tsx?$/ },
  { dir: "apps/marketing/lib", ext: /\.ts$/, skip: /\/generated\// },
  { dir: "apps/marketing/data", ext: /competitors\.json$/ },
  { dir: "apps/docs/src/content", ext: /\.mdx?$/ },
];

const paid = PLANS[UPGRADE_PLAN.id];
const feature = (id: (typeof FEATURES)[number]["id"]) => FEATURES.find((f) => f.id === id)!;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const grant = (id: (typeof FEATURES)[number]["id"]) => {
  const f = feature(id);
  return escape(formatAmount(f, f.free));
};

const LITERALS: [string, RegExp][] = [
  ["paid plan minimum or included usage", new RegExp(`\\$(${paid.monthlyUsd}|${paid.creditUsd})(?![\\d.,])`)],
  ["free storage", new RegExp(`\\b${grant("storage_mb")}\\b`)],
  ["free image transformations", new RegExp(`\\b${grant("image_transformations")} (image )?transformations\\b`)],
  ["free video", new RegExp(`\\b${grant("video_processing_seconds")}(utes)? of video\\b`)],
  ["free CDN requests", new RegExp(`\\b${grant("cdn_requests")} CDN requests\\b`)],
  ...Object.values(PLANS).map(
    (plan) => [`bucket count (${plan.name})`, new RegExp(`\\b${plan.buckets} buckets?\\b`)] as [string, RegExp],
  ),
  ["hand-written plans table row", /^\|\s*(Buckets|Team members)\s*\|/],
];

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else yield path;
  }
}

test("marketing and docs sources type no plan figure by hand", () => {
  const found: string[] = [];
  for (const { dir, ext, skip } of SOURCES) {
    for (const path of files(join(root, dir))) {
      if (!ext.test(path) || skip?.test(path)) continue;
      readFileSync(path, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const [what, re] of LITERALS) {
            if (re.test(line)) found.push(`${path.slice(root.length)}:${i + 1} ${what}: ${line.trim().slice(0, 100)}`);
          }
        });
    }
  }
  assert.deepEqual(found, [], "read these from @openinary/plans instead");
});
