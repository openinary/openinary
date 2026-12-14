"use client";

import { type DashboardAdapter, DashboardProvider } from "@openinary/dashboard";
import { DOCS_SITE_URL } from "@openinary/site";
import { Toaster } from "@openinary/ui";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import Link from "next/link";
import { notFound, usePathname, useRouter } from "next/navigation";
import { ThemeProvider } from "next-themes";
import { CACHE_MAX_AGE, persister, queryClient } from "@/utils/orpc";

/**
 * The shell and its parts come from @openinary/dashboard, which asks the app
 * for its router and a few product hooks. The panel only draws the shell, so
 * the product hooks answer "nothing here": no screen that reads them is used.
 */
const adapter: DashboardAdapter = {
  Link,
  useRouter,
  usePathname,
  useSearchParam: () => [null, () => {}],
  notFound,
  useWorkspaceName: () => "Admin",
  storageNoun: "bucket",
  docsUrl: DOCS_SITE_URL,
  useHasApiKey: () => undefined,
  useCanManageApiKeys: () => false,
  useOnboardingSignals: () => ({ hasUploaded: undefined, hasDelivered: undefined }),
  useAiPrompt: () => null,
  aiPromptSample: "",
};

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    // Same settings as the customer app (apps/cloud/web/src/components/providers.tsx):
    // the .dark class carries the palette, and the OS preference decides until
    // the account menu's Theme is used.
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {/* Persisting rather than plain QueryClientProvider: without it the cache
          dies with the page, and every reload or return to an already-visited
          account refetched four upstreams behind a blank screen. */}
      <PersistQueryClientProvider
        client={queryClient}
        // `buster` versions the persisted shape: a page that reads a field
        // the previous deploy never wrote would otherwise crash on the
        // restored cache before the refetch could repair it. Bump it whenever
        // a procedure's answer gains a field a page relies on.
        persistOptions={{ persister, maxAge: CACHE_MAX_AGE, buster: "2" }}
      >
        <DashboardProvider adapter={adapter}>{children}</DashboardProvider>
        <Toaster />
      </PersistQueryClientProvider>
    </ThemeProvider>
  );
}
