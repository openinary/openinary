"use client";

import {
  AccountRow,
  Crumb,
  MenuItem,
  MenuSeg,
  MenuSep,
  NavLink,
  Shell,
  SidebarApp,
  TopBar,
  useHydrated,
} from "@openinary/dashboard";
import { useQuery } from "@tanstack/react-query";
import { useParams, usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Skeleton } from "skullet/react";
import { adminFetch, orpc } from "@/utils/orpc";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "/";

/**
 * The panel's sections. The topbar takes its section from here. The waitlist
 * is no longer used: its page stays at /waitlist but is out of the menu.
 */
const NAV = [
  { title: "Users", url: "/", icon: "users" },
  { title: "Takedown", url: "/takedown", icon: "shield" },
] as const;

/** "/" only matches itself; /users/<id> belongs to the Users entry. */
const isActive = (pathname: string, url: string) =>
  url === "/"
    ? pathname === "/" || pathname.startsWith("/users")
    : pathname.startsWith(url);

const THEMES = [
  ["light", "sun", "Light"],
  ["dark", "moon", "Dark"],
  ["system", "monitor", "System"],
] as const;

/**
 * Who is signed in: the session cookie is the customer app's, so the panel
 * asks the same auth server rather than keeping a copy of its own.
 */
function Account() {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const { data } = useQuery({
    queryKey: ["admin", "session"],
    queryFn: () =>
      adminFetch<{ user: { name: string; email: string; image?: string | null } } | null>(
        "/api/auth/get-session",
      ),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const user = data?.user ?? { name: "Administrator", email: "admin@example.com", image: null };
  return (
    <Skeleton loading={!data} id="admin-account" label="Loading your account">
      <AccountRow name={user.name || user.email.split("@")[0]} email={user.email} image={user.image}>
        <MenuSeg
          label="Theme"
          value={hydrated ? (theme ?? "system") : undefined}
          options={THEMES}
          onChange={setTheme}
        />
        <MenuSep />
        <MenuItem icon="ext" href={APP_URL} external>
          Customer dashboard
        </MenuItem>
        <MenuSep />
        <MenuItem
          icon="logout"
          onSelect={async () => {
            await adminFetch("/api/auth/sign-out", { method: "POST", body: "{}" });
            window.location.assign(APP_URL);
          }}
        >
          Sign out
        </MenuItem>
      </AccountRow>
    </Skeleton>
  );
}

function AdminSidebar() {
  return (
    <SidebarApp
      brand={<img src="/icon.svg" alt="" width={16} height={16} />}
      tag={<span className="badge admin-tag">Admin</span>}
      homeHref="/"
      footer={
        <NavLink href={APP_URL} icon="ext" external>
          Customer dashboard
        </NavLink>
      }
      account={<Account />}
    >
      {NAV.map((item) => (
        <NavLink key={item.url} href={item.url} icon={item.icon} exact={item.url === "/"}>
          {item.title}
        </NavLink>
      ))}
    </SidebarApp>
  );
}

/**
 * Admin / section, then on a fiche the account's email, and in its file
 * browser the bucket. Both names come from the fiche's query, which the page
 * below is reading anyway (same key, one request).
 */
function AdminTopBar() {
  const pathname = usePathname();
  const params = useParams<{ id?: string; bucketId?: string }>();
  const userId = params.id ? String(params.id) : null;
  const { data } = useQuery({
    ...orpc.admin.get.queryOptions({ input: { userId: userId ?? "" } }),
    enabled: Boolean(userId),
  });
  const section = NAV.find((n) => isActive(pathname, n.url)) ?? NAV[0];
  const bucket = params.bucketId
    ? (data?.buckets.find((b) => b.id === params.bucketId)?.name ?? params.bucketId)
    : null;
  const email = data?.user.email ?? "Account";
  return (
    <TopBar
      crumbs={[
        <Crumb key="admin" href="/">
          Admin
        </Crumb>,
        <Crumb key="section" href={section.url} cur={!userId}>
          {section.title}
        </Crumb>,
        userId && (
          <Crumb key="user" href={bucket ? `/users/${userId}` : undefined} cur={!bucket}>
            <span className="trunc">{email}</span>
          </Crumb>
        ),
        bucket && (
          <Crumb key="bucket" cur>
            <span className="trunc">{bucket}</span>
          </Crumb>
        ),
      ]}
    />
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <Shell sidebar={<AdminSidebar />} top={<AdminTopBar />}>
      {children}
    </Shell>
  );
}
