import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { adapter, rememberHasApiKey } from "@/components/dashboard-providers";

function hasApiKey(client: QueryClient) {
  let value: boolean | undefined;
  function Probe() {
    value = adapter.useHasApiKey();
    return null;
  }
  renderToString(createElement(QueryClientProvider, { client }, createElement(Probe)));
  return value;
}

test("the checklist sees a key as soon as the API keys page lists one", () => {
  const client = new QueryClient();
  rememberHasApiKey(client, 0);
  assert.equal(hasApiKey(client), false);
  rememberHasApiKey(client, 1);
  assert.equal(hasApiKey(client), true);
});
