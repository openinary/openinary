import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { check } from "../check/rules.mjs";

const head = 'import { Button } from "@openinary/design/button";\n';
const rules = (jsx) => check(`${head}export default () => ${jsx};`).map((p) => p.rule);

test("className places a component, it does not repaint it", () => {
  assert.deepEqual(rules('<Button className="mt-4 w-full md:-ml-2 self-start absolute top-0">Save</Button>'), []);
  assert.deepEqual(rules('<Button className="rounded-full hover:px-6">Save</Button>'), ["no-restyle", "no-restyle"]);
  assert.deepEqual(rules('<Button className={cn("w-full", big && "h-12")}>Save</Button>'), ["no-restyle"]);
  assert.deepEqual(rules('<Button className={size === "big" ? "w-full" : "w-40"}>Save</Button>'), []);
  assert.deepEqual(rules('<Button style={{ marginTop: 4, padding: 8 }}>Save</Button>'), ["no-restyle"]);
  // Your own element takes any class.
  assert.deepEqual(rules('<div className="rounded-oi-lg bg-oi-card p-4" />'), []);
});

test("colors are tokens", () => {
  assert.deepEqual(rules('<div className="bg-white text-[#111] dark:bg-zinc-900 text-oi-ink" />'), ["no-raw-color", "no-raw-color", "no-raw-color"]);
  assert.deepEqual(rules('<div style={{ color: "rgb(0 0 0 / .5)", background: "var(--oi-card)" }} />'), ["no-raw-color"]);
  assert.deepEqual(rules('<a href="#face">Anchor</a>'), []);
});

test("a button waits and navigates the right way", () => {
  assert.deepEqual(rules("<Button loading={saving} disabled={saving}>Save</Button>"), ["loading-disables"]);
  assert.deepEqual(rules("<Button loading={saving} disabled={!valid}>Save</Button>"), []);
  assert.deepEqual(rules('<Button onClick={() => navigate("/files")}>Files</Button>'), ["no-onclick-navigation"]);
  assert.deepEqual(rules("<Button onClick={() => { save(); navigate(next); }}>Save</Button>"), []);
});

test("native controls have a component", () => {
  assert.deepEqual(rules('<><button>Go</button><input type="checkbox" /><input type="hidden" name="id" /></>'), ["no-native-control", "no-native-control"]);
});

test("areas with no look take tokens, and render picks the element", () => {
  const load = 'import { ContextMenuTrigger } from "@openinary/design/context-menu";\n';
  assert.deepEqual(check(`${load}const a = <ContextMenuTrigger render={<button type="button" />} className="rounded-oi-lg bg-oi-card" />;`), []);
  assert.equal(check(`${load}const a = <ContextMenuTrigger className="bg-white" />;`).length, 1);
});

test("an exception gives its reason", () => {
  assert.deepEqual(check('{/* design-check-ignore no-raw-color: a brand logo */}\nconst a = <i className="bg-white" />;'), []);
  assert.equal(check('// design-check-ignore no-raw-color\nconst a = <i className="bg-white" />;').length, 1);
});

test("the documentation's examples pass", () => {
  const root = new URL("../../../apps/docs/src/examples/", import.meta.url);
  const problems = readdirSync(root, { recursive: true })
    .filter((f) => f.endsWith(".tsx"))
    .flatMap((f) => check(readFileSync(new URL(f, root), "utf8"), f).map((p) => `${f}:${p.line} ${p.rule}: ${p.message}`));
  assert.deepEqual(problems, []);
});
