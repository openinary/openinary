import { IntegratePage, ImagesPage, UploaderPage, VideosPage } from "@openinary/dashboard";
import { ONBOARDED_COOKIE } from "@openinary/ui/server";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { NuqsAdapter } from "nuqs/adapters/tanstack-router";

import { AppShell } from "@/components/app-shell";
import { AssetsView } from "@/components/assets-view";
import { ClaimView } from "@/components/claim-view";
import { ConsentView } from "@/components/consent-view";
import { HomeView } from "@/components/home-view";
import { InviteView } from "@/components/invite-view";
import Providers from "@/components/providers";
import { Settings } from "@/components/settings/settings-pages";
import { SignOutPage } from "@/components/sign-out-page";
import { SIGNED_IN_HINT_COOKIE } from "@/lib/cookies";
import { readCookie } from "@/lib/read-cookie";

const rootRoute = createRootRoute({
  component: () => (
    <Providers>
      <NuqsAdapter>
        <Outlet />
      </NuqsAdapter>
    </Providers>
  ),
  notFoundComponent: () => (
    <p className="text-muted-foreground grid min-h-svh place-items-center text-sm">
      404 · This page could not be found.
    </p>
  ),
});

// Every signed-in route shares one shell (session gate, providers, sidebar).
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  component: () => (
    <AppShell
      // Hints written by AppShell and OnboardingGate on earlier visits, so the
      // first paint can guess which screen is coming.
      signedInHint={readCookie(SIGNED_IN_HINT_COOKIE) === "1"}
      onboardedHint={readCookie(ONBOARDED_COOKIE) === "1"}
      // Better Auth's last-used cookie: greets a returning visitor at once.
      lastMethodHint={readCookie("better-auth.last_used_login_method")}
    >
      <Outlet />
    </AppShell>
  ),
});

const page = (path: string, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => appRoute, path, component });

/** Old tab names, kept working for bookmarks and links in emails. */
const RENAMED: Record<string, string> = {
  account: "profile",
  workspace: "general",
  users: "members",
  team: "members",
  logs: "activity",
  // Storage lives in each bucket's details now.
  storage: "buckets",
  // Plan and Usage became Usage & billing; quota errors still say ?settings=plan.
  plan: "billing",
};

const settingsTab = createRoute({
  getParentRoute: () => appRoute,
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

const invite = createRoute({
  getParentRoute: () => appRoute,
  path: "/invite/$id",
  component: function Invite() {
    return <InviteView id={invite.useParams().id} />;
  },
});

// Where an agent account's claim email lands (server lib/agent-provision.ts).
// Outside the shell: claiming is what signs the visitor in.
const claim = createRoute({
  getParentRoute: () => rootRoute,
  path: "/claim",
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : "",
  }),
  component: function Claim() {
    return <ClaimView token={claim.useSearch().token} />;
  },
});

const routeTree = rootRoute.addChildren([
  appRoute.addChildren([
    createRoute({
      getParentRoute: () => appRoute,
      path: "/",
      // Settings used to be a dialog opened by ?settings=<tab>. Those links are
      // in sent emails and in the API's planUrl, so they keep working.
      beforeLoad: ({ location }) => {
        const tab = new URLSearchParams(location.searchStr).get("settings");
        if (tab && /^[a-z-]+$/.test(tab)) throw redirect({ href: `/settings/${tab}` });
      },
      component: AssetsView,
    }),
    page("/get-started", HomeView),
    page("/get-started/images", ImagesPage),
    page("/get-started/videos", VideosPage),
    page("/get-started/uploader", UploaderPage),
    page("/get-started/integrate", IntegratePage),
    createRoute({
      getParentRoute: () => appRoute,
      path: "/settings",
      beforeLoad: () => {
        throw redirect({ to: "/settings/$tab", params: { tab: "profile" } });
      },
    }),
    settingsTab,
    invite,
    page("/oauth/consent", ConsentView),
  ]),
  claim,
  createRoute({ getParentRoute: () => rootRoute, path: "/sign-out", component: SignOutPage }),
]);

export const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
