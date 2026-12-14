import { createRootRoute, createRoute, createRouter, Outlet } from "@tanstack/react-router";

import { AdminShell } from "@/components/admin-shell";
import Providers from "@/components/providers";
import Account from "@/pages/account";
import Bucket from "@/pages/bucket";
import Takedown from "@/pages/takedown";
import Users from "@/pages/users";
import Waitlist from "@/pages/waitlist";

// No gate here: worker.ts refuses anyone but the administrator before a single
// file of this app is served, so everything below is written for a reader who
// is already known to be allowed in.
const rootRoute = createRootRoute({
  component: () => (
    <Providers>
      <AdminShell>
        <Outlet />
      </AdminShell>
    </Providers>
  ),
  notFoundComponent: () => (
    <div className="page">
      <div className="empty">This page could not be found.</div>
    </div>
  ),
});

const page = (path: string, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => rootRoute, path, component });

const routeTree = rootRoute.addChildren([
  page("/", Users),
  page("/waitlist", Waitlist),
  page("/takedown", Takedown),
  page("/users/$id", Account),
  page("/users/$id/buckets/$bucketId", Bucket),
]);

export const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
