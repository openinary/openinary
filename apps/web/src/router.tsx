import {
  AssetsView,
  ImagesPage,
  IntegratePage,
  UploaderPage,
  VideosPage,
} from "@openinary/dashboard";
import { FieldErrors, Toaster } from "@openinary/ui";
import { ONBOARDED_COOKIE } from "@openinary/ui/server";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import { NuqsAdapter } from "nuqs/adapters/tanstack-router";

import { DashboardShell } from "@/components/dashboard-shell";
import { WebDashboardProvider } from "@/components/dashboard-providers";
import { OnboardingGate } from "@/components/onboarding-gate";
import { QueryProvider } from "@/components/query-provider";
import { Settings } from "@/components/settings/settings-pages";
import { WebOpeninaryProvider } from "@/components/web-openinary-provider";
import { API_BASE_URL } from "@/lib/api-base-url";
import { readCookie } from "@/lib/read-cookie";
import HomePage from "@/pages/home";
import InvitePage from "@/pages/invite";
import LoginPage from "@/pages/login";
import QueuePage from "@/pages/queue";
import SetupPage from "@/pages/setup";

const rootRoute = createRootRoute({
  component: () => (
    <QueryProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <WebOpeninaryProvider
          apiBaseUrl={API_BASE_URL}
          transformBaseUrl={process.env.NEXT_PUBLIC_TRANSFORM_BASE_URL}
        >
          <NuqsAdapter>
            <Outlet />
          </NuqsAdapter>
          <Toaster />
          <FieldErrors />
        </WebOpeninaryProvider>
      </ThemeProvider>
    </QueryProvider>
  ),
  notFoundComponent: () => (
    <p className="text-muted-foreground grid min-h-svh place-items-center text-sm">
      404 · This page could not be found.
    </p>
  ),
});

// Every signed-in route shares one shell; DashboardShell sends anyone
// without a session to /login, and the API checks the session on every call.
const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "dashboard",
  component: () => (
    <WebDashboardProvider>
      <DashboardShell>
        <Outlet />
      </DashboardShell>
      {/* Written by OnboardingGate once an account here is known to be onboarded. */}
      <OnboardingGate onboardedHint={readCookie(ONBOARDED_COOKIE) === "1"} />
    </WebDashboardProvider>
  ),
});

const page = (path: string, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => dashboardRoute, path, component });

/** Old tab names, kept working for bookmarks and links in emails. */
const RENAMED: Record<string, string> = {
  account: "profile",
  workspace: "general",
  users: "members",
  team: "members",
  logs: "activity",
  // Storage moved into each bucket's details.
  storage: "buckets",
};

const settingsTab = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/settings/$tab",
  beforeLoad: ({ params }) => {
    if (Object.hasOwn(RENAMED, params.tab)) {
      throw redirect({ to: "/settings/$tab", params: { tab: RENAMED[params.tab] } });
    }
  },
  component: function SettingsTab() {
    return <Settings tab={settingsTab.useParams().tab} />;
  },
});

const routeTree = rootRoute.addChildren([
  dashboardRoute.addChildren([
    createRoute({
      getParentRoute: () => dashboardRoute,
      path: "/",
      // Settings used to be a dialog opened by ?settings=<tab>; keep old links.
      beforeLoad: ({ location }) => {
        const tab = new URLSearchParams(location.searchStr).get("settings");
        if (tab && /^[a-z-]+$/.test(tab)) throw redirect({ href: `/settings/${tab}` });
      },
      component: AssetsView,
    }),
    page("/get-started", HomePage),
    page("/get-started/images", ImagesPage),
    page("/get-started/videos", VideosPage),
    page("/get-started/uploader", UploaderPage),
    page("/get-started/integrate", IntegratePage),
    createRoute({
      getParentRoute: () => dashboardRoute,
      path: "/settings",
      beforeLoad: () => {
        throw redirect({ to: "/settings/$tab", params: { tab: "profile" } });
      },
    }),
    settingsTab,
    // A bare debugging page: DashboardShell draws no frame under /debug.
    page("/debug/queue", QueuePage),
  ]),
  createRoute({ getParentRoute: () => rootRoute, path: "/login", component: LoginPage }),
  createRoute({ getParentRoute: () => rootRoute, path: "/setup", component: SetupPage }),
  createRoute({ getParentRoute: () => rootRoute, path: "/invite/$token", component: InvitePage }),
  // The uploader moved into the dashboard (Build, Uploader).
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/uploader-demo",
    beforeLoad: () => {
      throw redirect({ to: "/get-started/uploader" });
    },
  }),
]);

export const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
