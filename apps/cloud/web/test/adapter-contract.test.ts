import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { adapter } from "@/components/dashboard-providers";
import { orpc } from "@/utils/orpc";

type Role = "owner" | "admin" | "member";

/** A query client holding every answer the given role is allowed to read. */
function loadedCache(role: Role) {
  const client = new QueryClient();
  const seed = (options: { queryKey: readonly unknown[] }, data: unknown) =>
    client.setQueryData(options.queryKey, data);
  seed(orpc.team.overview.queryOptions(), {
    role,
    enabled: true,
    current: { id: "acc", name: "Acme" },
    accounts: [],
  });
  seed(orpc.bucket.list.queryOptions(), [{ id: "b1", name: "media", active: true }]);
  seed(orpc.usage.get.queryOptions(), { features: { cdn_requests: { used: 0 } } });
  seed(orpc.usage.onboarding.queryOptions(), { uploaded: false });
  seed(orpc.agent.list.queryOptions(), []);
  seed(orpc.team.members.queryOptions(), {
    members: [{ id: null, userId: "acc", role: "owner" }],
    invitations: [],
    seats: { used: 1, limit: 1 },
  });
  if (role !== "member") seed(orpc.apiKey.list.queryOptions(), []);
  return client;
}

function readAdapter(role: Role) {
  const values: Record<string, unknown> = {};
  function Probe() {
    values.hasApiKey = adapter.useHasApiKey();
    values.canManageApiKeys = adapter.useCanManageApiKeys();
    const signals = adapter.useOnboardingSignals();
    values.hasUploaded = signals.hasUploaded;
    values.hasDelivered = signals.hasDelivered;
    values.workspaceName = adapter.useWorkspaceName();
    values.aiPrompt = adapter.useAiPrompt();
    values.agents = adapter.useConnectedAgents?.().agents;
    // null (not offered to this role) is settled too: only undefined waits.
    const account = adapter.useAccountSignals?.();
    values.hasTeammate = account?.hasTeammate;
    values.onPayAsYouGo = account?.onPayAsYouGo;
    return null;
  }
  renderToString(
    createElement(QueryClientProvider, { client: loadedCache(role) }, createElement(Probe)),
  );
  return values;
}

for (const role of ["owner", "admin", "member"] as const) {
  test(`every adapter hook settles for a ${role} once its reads are in`, () => {
    for (const [hook, value] of Object.entries(readAdapter(role))) {
      assert.notEqual(value, undefined, `${hook} is still undefined for a ${role}`);
    }
  });
}
