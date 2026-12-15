import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { readProps, undocumented } from "../scripts/props.mjs";

const docs = new URL("../../../apps/docs/src/", import.meta.url);
const components = readProps();

test("props.json matches the types", () => {
  const written = JSON.parse(readFileSync(new URL("../props.json", import.meta.url), "utf8"));
  assert.deepEqual(written, components, "run node scripts/props.mjs");
  assert.deepEqual(undocumented(components), [], "needs a TSDoc comment");
});

test("every component is documented with its props", () => {
  const pages = new URL("content/docs/design/components/", docs);
  const text = readdirSync(pages).map((f) => readFileSync(new URL(f, pages), "utf8")).join("\n");
  const missing = Object.keys(components).filter((name) => !new RegExp(`<Props of="[^"]*\\b${name}\\b`).test(text));
  assert.deepEqual(missing, []);
  const files = new Set(Object.values(components).map((c) => c.file));
  assert.deepEqual([...files].filter((f) => !existsSync(new URL(`${f}.mdx`, pages))), [], "has no page");
});

test("every example on a page exists, and every example is on a page", () => {
  const pages = new URL("content/docs/design/", docs);
  const text = readdirSync(pages, { recursive: true })
    .filter((f) => f.endsWith(".mdx"))
    .map((f) => readFileSync(new URL(f, pages), "utf8"))
    .join("\n");
  const used = [...text.matchAll(/<Example[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
  const written = readdirSync(new URL("examples/", docs), { recursive: true })
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => f.replace(/\.tsx$/, ""));
  assert.deepEqual([...new Set(used)].sort(), written.sort());
});

test("no em or en dash", () => {
  for (const root of [new URL("content/docs/design/", docs), new URL("examples/", docs), new URL("../src/", import.meta.url)])
    for (const f of readdirSync(root, { recursive: true }))
      if (/\.(mdx|tsx?|css)$/.test(f)) assert.doesNotMatch(readFileSync(new URL(f, root), "utf8"), /[–—]/, f);
});
