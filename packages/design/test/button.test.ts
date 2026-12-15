import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button } from "../src/button";

const html = (props: object) => renderToStaticMarkup(createElement(Button, { children: "Docs", ...props }));

test("a button that is a link is announced as one", () => {
  assert.match(html({ render: createElement("a", { href: "/docs" }), nativeButton: false }), /^<a[^>]* role="link"/);
  assert.match(html({ render: createElement("div"), nativeButton: false }), /^<div[^>]* role="button"/);
  assert.doesNotMatch(html({}), /^<button[^>]* role=/);
});

test("loading keeps the button focusable", () => {
  assert.doesNotMatch(html({ loading: true }), /^<button[^>]* disabled/);
  assert.match(html({ disabled: true }), /^<button[^>]* disabled/);
});
