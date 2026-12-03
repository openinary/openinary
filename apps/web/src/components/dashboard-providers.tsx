"use client";

import {
  type DashboardAdapter,
  DashboardProvider,
  useDeliveryBase,
  useHydrated,
} from "@openinary/dashboard";
import { DOCS_SITE_URL } from "@openinary/site";
import { integrationPrompt } from "@openinary/site/integration-prompt";
import { assertOk, useOpeninary } from "@openinary/ui";
import { type QueryClient, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { notFound, usePathname, useRouter } from "next/navigation";
import { useQueryState } from "nuqs";
import { useEffect } from "react";
import { can } from "shared/permissions";

import { useOnboardingState } from "@/components/onboarding-gate";
import { confirmPendingLoginMethod } from "@/components/sso-buttons";
import { authClient, useRole, useSession } from "@/lib/auth-client";
import { toAbsoluteUrl } from "@/lib/utils";

/**
 * Viewers can't hold API keys. Allowed until the role is known, so a direct
 * link to the page doesn't 404 while the session loads.
 */
export function useCanManageApiKeys() {
  const role = useRole();
  return role === undefined || can(role, "apiKeys:manage");
}

const HAS_API_KEY = ["openinary", "api-keys", "any"] as const;

/** The API keys page calls this whenever it loads the list, so the checklist ticks at once. */
export function rememberHasApiKey(queryClient: QueryClient, count: number) {
  queryClient.setQueryData(HAS_API_KEY, count > 0);
}

/** Nothing but someone creating one makes an API key exist. */
function useHasApiKey() {
  // A viewer's list would only 403; the step stays open for them (false, not
  // undefined, or the checklist waits on it forever).
  const canListKeys = useCanManageApiKeys();
  const hasKey = useQuery({
    queryKey: HAS_API_KEY,
    queryFn: async () => {
      const result = await authClient.apiKey.list();
      if (result.error) throw new Error(result.error.message);
      return result.data.apiKeys.length > 0;
    },
    enabled: canListKeys,
  }).data;
  return canListKeys ? hasKey : false;
}

/**
 * The checklist's other signals, each one something only the user's own app
 * can cause:
 *
 * - `hasUploaded`: set by the API on the first upload that came with an API
 *   key or a presigned signature. The dashboard uploads with the session
 *   cookie and never sets it.
 * - `hasDelivered`: the delivery log holds a successful line, and the log
 *   skips the dashboard's own requests.
 */
function useOnboardingSignals() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const onboarding = useQuery({
    queryKey: ["openinary", "onboarding", apiBaseUrl],
    queryFn: async (): Promise<{ uploaded: boolean; delivered: boolean }> => {
      const res = await fetch(`${apiBaseUrl}/activity/onboarding`);
      assertOk(res);
      return res.json();
    },
    // The checklist is waiting on the user's own app: look again every few
    // seconds until both have happened, so a step ticks while they watch.
    refetchInterval: ({ state }) =>
      state.data?.uploaded && state.data.delivered ? false : 4000,
  });

  return {
    hasUploaded: onboarding.data?.uploaded,
    hasDelivered: onboarding.data?.delivered,
  };
}

function useAiPrompt() {
  const { apiBaseUrl } = useOpeninary();
  const deliveryBase = useDeliveryBase();
  // Both URLs are resolved against window.location: wait for hydration so the server's HTML matches.
  const hydrated = useHydrated();
  return hydrated && deliveryBase
    ? integrationPrompt({
        product: "self-hosted",
        apiBaseUrl: toAbsoluteUrl(apiBaseUrl),
        deliveryBase,
      })
    : null;
}

export const adapter: DashboardAdapter = {
  Link,
  useRouter,
  usePathname,
  useSearchParam: (key) => useQueryState(key),
  notFound,
  // The instance-wide name set during onboarding, like the sidebar shows.
  useWorkspaceName: () => {
    const { data } = useOnboardingState();
    return data ? (data.workspace?.name ?? "Openinary") : null;
  },
  storageNoun: "storage",
  docsUrl: DOCS_SITE_URL,
  useHasApiKey,
  useCanManageApiKeys,
  useOnboardingSignals,
  useAiPrompt,
  aiPromptSample: integrationPrompt({
    product: "self-hosted",
    apiBaseUrl: "https://media.example.com/api",
    deliveryBase: "https://media.example.com",
  }),
};

export function WebDashboardProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // A single sign-on callback that worked lands here: only now does the
  // provider clicked on the sign-in page earn its "Last used" pill.
  const signedIn = !!useSession().data?.session;
  useEffect(() => {
    if (signedIn) confirmPendingLoginMethod();
  }, [signedIn]);

  return <DashboardProvider adapter={adapter}>{children}</DashboardProvider>;
}
