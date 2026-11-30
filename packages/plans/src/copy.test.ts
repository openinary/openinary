// The marketing site, the docs and the dashboards read every plan figure from this catalog.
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
  { dir: "apps/cloud/web/src", ext: /\.tsx?$/ },
  { dir: "packages/ui/src", ext: /\.tsx?$/ },
  { dir: "packages/dashboard/src", ext: /\.tsx?$/ },
];

const paid = PLANS[UPGRADE_PLAN.id];
const feature = (id: (typeof FEATURES)[number]["id"]) => FEATURES.find((f) => f.id === id)!;
const grant = (id: (typeof FEATURES)[number]["id"]) => {
  const f = feature(id);
  return formatAmount(f, f.free);
};

const isWord = (c: string | undefined) => c !== undefined && /\w/.test(c);
const wordEnd = (rest: string) => !isWord(rest[0]);

/** True when `phrase` sits in `line` with no word character before it and `after` accepts what follows. */
function has(line: string, phrase: string, after = wordEnd): boolean {
  for (let i = line.indexOf(phrase); i !== -1; i = line.indexOf(phrase, i + 1)) {
    if (!isWord(line[i - 1]) && after(line.slice(i + phrase.length))) return true;
  }
  return false;
}

const LITERALS: [string, (line: string) => boolean][] = [
  [
    "paid plan minimum or included usage",
    (line) => [paid.monthlyUsd, paid.creditUsd].some((usd) => has(line, `$${usd}`, (rest) => !/^[\d.,]/.test(rest))),
  ],
  ["free storage", (line) => has(line, grant("storage_mb"))],
  [
    "free image transformations",
    (line) => ["", "image "].some((w) => has(line, `${grant("image_transformations")} ${w}transformations`)),
  ],
  ["free video", (line) => ["", "utes"].some((w) => has(line, `${grant("video_processing_seconds")}${w} of video`))],
  ["free CDN requests", (line) => has(line, `${grant("cdn_requests")} CDN requests`)],
  ...Object.values(PLANS).map((plan): [string, (line: string) => boolean] => [
    `bucket count (${plan.name})`,
    (line) => has(line, `${plan.buckets} bucket`, (rest) => wordEnd(rest.startsWith("s") ? rest.slice(1) : rest)),
  ]),
  ["hand-written plans table row", (line) => /^\|\s*(Buckets|Team members)\s*\|/.test(line)],
];

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else yield path;
  }
}

test("sources type no plan figure by hand", () => {
  const found: string[] = [];
  for (const { dir, ext, skip } of SOURCES) {
    for (const path of files(join(root, dir))) {
      if (!ext.test(path) || skip?.test(path)) continue;
      readFileSync(path, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const [what, matches] of LITERALS) {
            if (matches(line)) found.push(`${path.slice(root.length)}:${i + 1} ${what}: ${line.trim().slice(0, 100)}`);
          }
        });
    }
  }
  assert.deepEqual(found, [], "read these from @openinary/plans instead");
});
