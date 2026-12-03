"use client";

import { ConsentScreen, type ConsentStep, useDashboard, useDocumentTitle } from "@openinary/dashboard";
import { SITE_URL } from "@openinary/site";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { client, orpc } from "@/utils/orpc";

/**
 * Where the OAuth server sends someone to approve an agent (Claude Code,
 * Cursor...) connecting through the MCP server. Inside the (app) group, so
 * AppShell signs them in first. The query string is the server's signed
 * authorization request; the client plugin sends it back with the answer.
 *
 * The agent acts on the workspace active right now, in the bucket picked here
 * (rpc mcp.prepareConsent records it with the terms, just before the consent).
 * `?preview=1` is Settings > AI & MCP's preview: drawn, never sent.
 */
export function ConsentView() {
  const { Link } = useDashboard();
  const [answered, setAnswered] = useState<"allowed" | "denied" | null>(null);
  const params = typeof window === "undefined" ? null : new URLSearchParams(window.location.search);
  const clientId = params?.get("client_id") ?? null;
  const preview = params?.get("preview") === "1";

  const oauthClient = useQuery({
    queryKey: ["oauth-client", clientId],
    enabled: !!clientId && !preview,
    queryFn: async () => {
      const { data, error } = await authClient.oauth2.publicClient({
        query: { client_id: clientId as string },
      });
      if (error) throw new Error(error.message);
      return data as { client_name?: string };
    },
    retry: false,
  });
  const context = useQuery(orpc.mcp.consentContext.queryOptions());

  const name = preview ? "Claude Code" : oauthClient.data?.client_name || "An agent";
  useDocumentTitle(`Connect ${name}`);

  const step: ConsentStep = answered
    ? answered
    : preview
      ? context.isError
        ? "error"
        : context.data
          ? "ask"
          : "loading"
      : !clientId || oauthClient.isError
        ? "expired"
        : context.isError
          ? "error"
          : oauthClient.isLoading || !context.data
            ? "loading"
            : "ask";

  const respond = async (accept: boolean) => {
    const { data, error } = await authClient.oauth2.consent({ accept });
    if (error) {
      toast.error(error.message ?? "Something went wrong");
      return;
    }
    // Answered: say so here first. The redirect below hands the code to the
    // agent's local callback, and some agents answer it without a page of
    // their own, which leaves the browser on this one.
    setAnswered(accept ? "allowed" : "denied");
    const url = (data as { url?: string } | null)?.url;
    if (url) window.location.assign(url);
  };

  return (
    <ConsentScreen
      step={step}
      agentName={name}
      context={context.data}
      error={context.error?.message}
      onRetry={() => context.refetch()}
      preview={preview}
      termsUrl={`${SITE_URL}/terms`}
      settingsHref="/settings/mcp"
      homeHref="/get-started"
      Link={Link}
      onAllow={async (bucketId) => {
        try {
          await client.mcp.prepareConsent({ clientId: clientId as string, bucketId, acceptTerms: true });
        } catch (e) {
          toast.error((e as Error).message || "Something went wrong");
          return;
        }
        await respond(true);
      }}
      onDeny={() => respond(false)}
    />
  );
}
