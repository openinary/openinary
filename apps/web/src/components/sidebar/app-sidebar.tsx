"use client";

import {
  AccountMenu,
  AppNavLinks,
  Crumb,
  EnvTag,
  I,
  Menu,
  MenuItem,
  MenuLabel,
  MenuSep,
  MenuSearch,
  NavLink,
  openQuickActions,
  pageOf,
  type SettingsNavItem,
  SidebarApp,
  SidebarNotice,
  Btn,
  SidebarSettings,
  TopBar,
  useBuckets,
  useHydrated,
  WsLogo,
} from "@openinary/dashboard";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Skeleton } from "skullet/react";

import { can, isRole } from "shared/permissions";

import { useActiveBucket } from "@/components/active-bucket";
import { useCanManageApiKeys } from "@/components/dashboard-providers";
import { useOnboardingState } from "@/components/onboarding-gate";
import { useBucketEnvs } from "@/components/settings/buckets-tab";
import { useVersion, useVersionInfo } from "@/components/sidebar/version-display";
import { signOut, useRole, useSession } from "@/lib/auth-client";

export const UPLOADER_HREF = "/get-started/uploader";
const DOCS_URL = "https://openinary.dev/docs";

// Drawn under the account row's skeleton while the session loads, never shown.
const SAMPLE_USER = { name: "Sample person", email: "person@example.com", image: null };

/** A crumb's label under a remembered skeleton: it keeps its last width while the name loads. */
function CrumbLabel({ id, loading, children }: { id: string; loading: boolean; children: React.ReactNode }) {
  return (
    // skullet wraps its content in two blocks: the row is laid out inside them, as the crumb would.
    <Skeleton loading={loading} id={id} label="Loading" style={{ minWidth: 0 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>{children}</span>
    </Skeleton>
  );
}

const ROLE_KEY = "openinary:last-role";
const WS_NAME_KEY = "openinary:last-workspace-name";
const BUCKET_NAME_KEY = "openinary:last-bucket-name";
/**
 * The role, or until the session answers the one seen last visit (admin on a
 * first visit, as on a fresh instance), so the menu holds still while it loads.
 * Only hides links: the server checks every page and action.
 */
function useSteadyRole() {
  const role = useRole();
  const last = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(ROLE_KEY),
    () => null,
  );
  useEffect(() => {
    if (role) localStorage.setItem(ROLE_KEY, role);
  }, [role]);
  return role === undefined ? (isRole(last) ? last : "admin") : role;
}

/** The settings groups of a self-hosted instance, as this person may see them. */
export function useSettingsGroups(): { label: string; items: SettingsNavItem[] }[] {
  const role = useSteadyRole();
  const canKeys = useCanManageApiKeys();
  const manages = can(role, "settings:manage");
  const admin = role === "admin";
  return [
    {
      label: "Account",
      items: [
        { href: "/settings/profile", title: "Profile", icon: "user" },
        { href: "/settings/appearance", title: "Appearance", icon: "palette" },
      ],
    },
    {
      label: "Workspace",
      items: [
        ...(manages ? [{ href: "/settings/general", title: "General", icon: "building" }] : []),
        ...(admin ? [{ href: "/settings/members", title: "Members", icon: "users" }] : []),
        { href: "/settings/buckets", title: "Buckets", icon: "db" },
        { href: "/settings/activity", title: "Activity", icon: "activity" },
        ...(manages ? [{ href: "/settings/log-export", title: "Log export", icon: "plug2" }] : []),
        ...(manages ? [{ href: "/settings/instance", title: "Instance", icon: "server" }] : []),
      ],
    },
    ...(canKeys
      ? [{ label: "Developers", items: [{ href: "/settings/api-keys", title: "API keys", icon: "key" }] }]
      : []),
  ];
}

function Account() {
  const router = useRouter();
  const session = useSession().data?.user;
  const version = useVersion();
  const settings = useSettingsGroups();
  const user = session ?? SAMPLE_USER;
  return (
    <Skeleton loading={!session} id="sidebar-account" label="Loading your account">
      <AccountMenu
        name={user.name || user.email.split("@")[0]}
        email={user.email}
        image={user.image}
        profileHref="/settings/profile"
        settingsHref={settings[1].items[0]?.href ?? settings[0].items[0].href}
        version={version && version !== "latest" ? version : null}
        onSignOut={async () => {
          await signOut();
          router.push("/login");
        }}
      />
    </Skeleton>
  );
}

export function AppSidebar() {
  const pathname = usePathname();
  const groups = useSettingsGroups();
  if (pathname.startsWith("/settings"))
    return <SidebarSettings backHref="/get-started" groups={groups} account={<Account />} />;
  return (
    <SidebarApp
      brand={<img src="/icon.svg" alt="" width={16} height={16} />}
      onSearch={openQuickActions}
      footer={
        <>
          <NavLink href={DOCS_URL} icon="docs" external>
            Docs
          </NavLink>
          <NavLink href={groups[0].items[0].href} icon="settings">
            Settings
          </NavLink>
        </>
      }
      notice={<UpdateNotice />}
      account={<Account />}
    >
      <AppNavLinks uploaderHref={UPLOADER_HREF} />
    </SidebarApp>
  );
}

/** A newer release is out: the prototype's notice card, once per release. */
function UpdateNotice() {
  const router = useRouter();
  const info = useVersionInfo().data;
  if (!info?.updateAvailable || !info.latest) return null;
  return (
    <SidebarNotice
      id={`update-${info.latest}`}
      title="Update available"
      action={
        <Btn v="sm" onClick={() => router.push("/settings/instance")}>
          How to update
        </Btn>
      }
    >
      Openinary {info.latest} is out. You’re on {info.version}.
    </SidebarNotice>
  );
}

/** Workspace / bucket / page. The bucket crumb is left out of workspace-level settings. */
export function AppTopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const groups = useSettingsGroups();
  const page = pageOf(pathname, UPLOADER_HREF, groups.flatMap((g) => g.items));
  // The query may already hold data on the client's first render: wait for hydration.
  const hydrated = useHydrated();
  const ws = useOnboardingState().data?.workspace;
  const workspace = hydrated ? ws : undefined;
  // Until it loads, the name seen last visit: the crumbs after it hold still.
  const lastName = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(WS_NAME_KEY),
    () => null,
  );
  const wsName = workspace ? workspace.name?.trim() || "Workspace" : lastName || "Workspace";
  useEffect(() => {
    if (workspace) localStorage.setItem(WS_NAME_KEY, wsName);
  }, [workspace, wsName]);
  const manages = can(useRole(), "settings:manage");
  const showBucket = !page.settings || pathname.startsWith("/settings/api-keys");

  const wsCrumb = (short: boolean) => (
    <Menu
      key="ws"
      align="start"
      width={240}
      trigger={
        <Crumb cur aria-haspopup="menu" aria-label={short ? wsName : undefined}>
          <CrumbLabel id={short ? "crumb-ws-short" : "crumb-ws"} loading={!workspace}>
            <WsLogo name={wsName} logo={workspace?.logo} />
            {!short && <span className="trunc">{wsName}</span>}
          </CrumbLabel>
          <I n="updown" s="xs" />
        </Crumb>
      }
    >
      <MenuLabel>This instance</MenuLabel>
      <MenuItem icon={<WsLogo name={wsName} logo={workspace?.logo} />} checked>
        {wsName}
      </MenuItem>
      <MenuSep />
      {manages && (
        <>
          <MenuItem icon="settings" onSelect={() => router.push("/settings/general")}>
            Workspace settings
          </MenuItem>
          <MenuItem icon="server" onSelect={() => router.push("/settings/instance")}>
            Instance
          </MenuItem>
        </>
      )}
    </Menu>
  );

  return (
    <TopBar
      onSearch={openQuickActions}
      mobileCrumbs={[wsCrumb(showBucket), showBucket && <BucketCrumb key="bk" />]}
      crumbs={[
        wsCrumb(false),
        showBucket && <BucketCrumb key="bk" />,
        page.settings && (
          <Crumb key="set" href={groups[0].items[0].href}>
            Settings
          </Crumb>
        ),
        page.group === "build" && <Crumb key="build">Build</Crumb>,
        <Crumb key="page" cur>
          <span className="trunc">{page.title}</span>
        </Crumb>,
      ]}
    />
  );
}

function BucketCrumb() {
  const router = useRouter();
  const buckets = useBuckets().data;
  const { bucketId, setBucketId } = useActiveBucket();
  const [q, setQ] = useState("");
  const envs = useBucketEnvs().data;
  const lastName = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(BUCKET_NAME_KEY),
    () => null,
  );
  // The name the loaded crumb shows (see `current` below), drawn next visit while the list loads.
  const name = buckets?.length
    ? (buckets.find((b) => b.id === bucketId && !b.isDefault) ?? buckets.find((b) => b.isDefault))?.name ?? "This server's disk"
    : null;
  useEffect(() => {
    // "" when nothing is connected: the "Connect a bucket" crumb.
    if (buckets) localStorage.setItem(BUCKET_NAME_KEY, name ?? "");
  }, [buckets, name]);
  // A bucket disconnected (here or elsewhere) since this browser picked it.
  useEffect(() => {
    if (buckets && bucketId && !buckets.some((b) => b.id === bucketId && !b.isDefault)) setBucketId(null);
  }, [buckets, bucketId, setBucketId]);

  if (!buckets && lastName === "")
    return (
      <Crumb>
        <CrumbLabel id="crumb-bucket-connect" loading>
          <I n="plus" s="xs" />
          <span className="trunc">Connect a bucket</span>
        </CrumbLabel>
      </Crumb>
    );
  if (!buckets)
    return (
      <Crumb cur>
        <CrumbLabel id="crumb-bucket" loading>
          <span className="bdot" style={{ background: "#16a34a" }} />
          <span className="trunc">{lastName || "This server's disk"}</span>
        </CrumbLabel>
        <I n="updown" s="xs" />
      </Crumb>
    );
  // A fresh instance (files on this server's disk, nothing connected): the prototype's call to action.
  if (!buckets.length)
    return (
      <Crumb onClick={() => router.push("/settings/buckets?connect=1")}>
        <CrumbLabel id="crumb-bucket" loading={false}>
          <I n="plus" s="xs" />
          <span className="trunc">Connect a bucket</span>
        </CrumbLabel>
      </Crumb>
    );
  // The default answers at the root: STORAGE_*, a default bucket, or the disk.
  const fallback = buckets.find((b) => b.isDefault);
  const envOf = (key: string) => envs?.environments.find((e) => e.id === envs.assigned[key]);
  const options = [
    { id: null as string | null, name: fallback?.name ?? "This server's disk", env: envOf(fallback?.id ?? "disk") },
    ...buckets.filter((b) => !b.isDefault).map((b) => ({ id: b.id as string | null, name: b.name, env: envOf(b.id) })),
  ];
  const current = options.find((o) => o.id === bucketId) ?? options[0];
  const shown = options.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Menu
      align="start"
      width={260}
      onOpenChange={(o) => !o && setQ("")}
      trigger={
        <Crumb cur aria-haspopup="menu">
          <CrumbLabel id="crumb-bucket" loading={false}>
            <span className="bdot" style={{ background: "#16a34a" }} />
            <span className="trunc">{current.name}</span>
          </CrumbLabel>
          <I n="updown" s="xs" />
        </Crumb>
      }
    >
      <MenuSearch value={q} onChange={setQ} placeholder="Find a bucket…" />
      {shown.map((o) => (
        <MenuItem
          key={o.id ?? "default"}
          icon={<span className="bdot" style={{ background: "#16a34a" }} />}
          checked={o.id === current.id}
          onSelect={() => {
            setBucketId(o.id);
            router.push("/");
          }}
        >
          {o.name}
          {o.env && <EnvTag env={o.env} />}
        </MenuItem>
      ))}
      {!shown.length && <MenuLabel>No bucket matches</MenuLabel>}
      <MenuSep />
      <MenuItem icon="db" onSelect={() => router.push("/settings/buckets")}>
        Manage buckets
      </MenuItem>
      <MenuItem icon="plus" onSelect={() => router.push("/settings/buckets?connect=1")}>
        Connect a bucket
      </MenuItem>
    </Menu>
  );
}
