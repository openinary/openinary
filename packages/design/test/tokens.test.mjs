// The contrast the foundations promise, checked in both themes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");
const block = (head) => Object.fromEntries([...css.split(head)[1].split("\n}")[0].matchAll(/--oi-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const light = block('[data-mode="light"] {');
const themes = { light, dark: { ...light, ...block('[data-mode="dark"] {') } };

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const surfaces = ["canvas", "page", "card", "control", "popover", "sunken"];
const pairs = [
  ...["ink", "ink-soft", "ink-weak", "accent-ink", "success-ink", "warning-ink", "danger-ink"].flatMap((t) => surfaces.map((s) => [t, s, 4.5])),
  // With no tint behind: a link, a menu row, an error under a field.
  ...["accent-text", "danger-text"].flatMap((t) => ["page", "card", "control", "popover"].map((s) => [t, s, 4.5])),
  ["on-accent", "accent", 4.5],
  ["on-danger", "danger", 4.5],
  ["on-inverse", "inverse", 4.5],
  ...["accent", "success", "warning", "danger"].map((t) => [`${t}-ink`, `${t}-tint`, 4.5]),
  ["warning-ink", "warning-wash", 4.5],
  ["danger-ink", "danger-wash", 4.5],
  // What is not text but has to be seen: icons, the ring, the series.
  ...["line-control", "ring", "accent", "success", "warning", "danger", "data-1", "data-2", "data-3", "data-4", "data-5", "data-6"].map((t) => [t, "card", 3]),
  ["ring", "canvas", 3],
];

for (const [name, theme] of Object.entries(themes)) {
  test(`contrast, ${name}`, () => {
    const low = pairs.map(([a, b, min]) => [a, b, min, contrast(theme[a], theme[b])]).filter(([, , min, got]) => got < min);
    assert.deepEqual(low.map(([a, b, min, got]) => `${a} on ${b}: ${got.toFixed(2)}, needs ${min}`), []);
  });
}
