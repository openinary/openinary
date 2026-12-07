"use client";

import { McpSettingsView } from "@openinary/dashboard";
import { DOCS_SITE_URL } from "@openinary/site";
import { agentSetupPrompt } from "@openinary/site/integration-prompt";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { client, orpc } from "@/utils/orpc";

const MCP_URL = `${process.env.NEXT_PUBLIC_SERVER_URL}/mcp`;

/** Settings > AI & MCP: the shared screen over the mcp rpc (worker/rpc/mcp.ts). */
export function McpTab() {
  const queryClient = useQueryClient();
  const overview = useQuery({
    ...orpc.mcp.overview.queryOptions(),
    // Calls arrive while the page is open: keep "Last call" and the log fresh.
    refetchInterval: 15_000,
  });
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: orpc.mcp.overview.key() });
  const update = useMutation({
    mutationFn: (input: Parameters<typeof client.mcp.update>[0]) =>
      client.mcp.update(input),
    onSettled: refresh,
  });
  const revoke = useMutation({
    mutationFn: (id: string) => client.mcp.revoke({ id }),
    onSettled: () => {
      refresh();
      // The Home's own list of this person's agents.
      queryClient.invalidateQueries({ queryKey: orpc.agent.list.key() });
    },
  });

  return (
    <McpSettingsView
      data={overview.data}
      error={overview.error ? overview.error.message || "Something went wrong." : null}
      onRetry={() => overview.refetch()}
      serverUrl={MCP_URL}
      agentPrompt={agentSetupPrompt}
      docsUrl={`${DOCS_SITE_URL}/cloud/agent-setup`}
      consentPreviewHref="/oauth/consent?preview=1"
      onAllowAgents={(allowAgents) => update.mutateAsync({ allowAgents })}
      onTool={(name, enabled) => update.mutateAsync({ tool: { name, enabled } })}
      onRevoke={(id) => revoke.mutateAsync(id)}
    />
  );
}
