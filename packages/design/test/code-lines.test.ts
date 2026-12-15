import assert from "node:assert/strict";
import { test } from "node:test";
import { markHtml, markOf } from "../src/code-lines";

test("a diff wins over a highlight", () => {
  assert.equal(markOf({ marked: [2], added: [2] }, 2), "added");
  assert.equal(markOf({ marked: [2] }, 3), undefined);
  assert.equal(markOf(undefined, 1), undefined);
});

test("marks the right line of highlighted HTML, and drops the second tab stop", () => {
  const html = '<pre class="shiki" tabindex="0"><code><span class="line">a</span>\n<span class="line diff">b</span>\n<span class="lines">c</span></code></pre>';
  assert.equal(
    markHtml(html, { removed: [2], marked: [3] }),
    '<pre class="shiki"><code><span class="line">a</span>\n<span data-mark="removed" class="line diff">b</span>\n<span class="lines">c</span></code></pre>',
  );
});
