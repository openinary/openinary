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
  SidebarSettings,
  Spin,
  Tag,
  TopBar,
  useHydrated,
  WsLogo,
  defaultWorkspaceName,
} from "@openinary/dashboard";
import { DOCS_SITE_URL } from "@openinary/site";
import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Skeleton } from "skullet/react";

import { useBucketSwitch } from "@/components/sidebar/bucket-switch-context";
import { ReleaseNotice } from "./release-notice";
import { CdnLimitCount } from "@/components/cdn-limit";
import { UpgradeCard } from "@/components/sidebar/upgrade-card";
import { openSupport } from "@/components/support";
import { useAccount } from "@/hooks/use-account";
import { useActiveBucket } from "@/hooks/use-active-bucket";
import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

export const UPLOADER_HREF = "/get-started/uploader";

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

/** Cloud's settings groups, as this member's role may see them. */
export function useSettingsGroups(): { label: string; items: SettingsNavItem[] }[] {
  const account = useAccount();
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
        { href: "/settings/general", title: "General", icon: "building" },
        { href: "/settings/members", title: "Members", icon: "users" },
        { href: "/settings/buckets", title: "Buckets", icon: "db" },
        { href: "/settings/activity", title: "Activity", icon: "activity" },
        ...(account.can("billing") ? [{ href: "/settings/billing", title: "Billing", icon: "card" }] : []),
      ],
    },
    {
      label: "Developers",
      items: [
        ...(account.can("apiKey.manage") ? [{ href: "/settings/api-keys", title: "API keys", icon: "key" }] : []),
        { href: "/settings/mcp", title: "AI & MCP", icon: "sparkles", tag: <Tag c="amber">Experimental</Tag> },
      ],
    },
  ];
}

function Account() {
  const router = useRouter();
  const session = authClient.useSession().data?.user;
  const user = session ?? SAMPLE_USER;
  return (
    <Skeleton loading={!session} id="sidebar-account" label="Loading your account">
      <AccountMenu
        name={user.name || user.email.split("@")[0]}
        email={user.email}
        image={user.image}
        profileHref="/settings/profile"
        settingsHref="/settings/general"
        onHelp={openSupport}
        onSignOut={() => authClient.signOut({ fetchOptions: { onSuccess: () => router.push("/") } })}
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
      notice={
        <>
          <ReleaseNotice />
          <UpgradeCard />
        </>
      }
      footer={
        <>
          <NavLink href={DOCS_SITE_URL} icon="docs" external>
            Docs
          </NavLink>
          <NavLink href={groups[0].items[0].href} icon="settings">
            Settings
          </NavLink>
        </>
      }
      account={<Account />}
    >
      <AppNavLinks uploaderHref={UPLOADER_HREF} homeTag={<CdnLimitCount />} />
    </SidebarApp>
  );
}

/** Workspace / bucket / page. The bucket crumb is left out of workspace-level settings. */
export function AppTopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const groups = useSettingsGroups();
  const page = pageOf(pathname, UPLOADER_HREF, groups.flatMap((g) => g.items));
  const showBucket = !page.settings || pathname.startsWith("/settings/api-keys");
  const account = useAccount();
  const user = authClient.useSession().data?.user;
  const { isSwitching, switchToAccount } = useBucketSwitch();
  // The session and the team overview may be cached before hydration.
  const hydrated = useHydrated();
  const current = hydrated && account.loaded ? account.accounts.find((a) => a.accountId === account.current) : undefined;
  // The owner's own account is "Ada's Workspace" until it is named (Settings > General).
  const nameOf = (a: { accountId: string; name: string | null }) =>
    a.name?.trim() || (a.accountId === user?.id ? defaultWorkspaceName(user.name) : "Workspace");

  const wsCrumb = (short: boolean) => (
    <Menu
      key="ws"
      align="start"
      width={240}
      trigger={
        <Crumb cur aria-haspopup="menu" aria-label={short && current ? nameOf(current) : undefined}>
          <CrumbLabel id={short ? "crumb-ws-short" : "crumb-ws"} loading={!current}>
            <WsLogo name={current ? nameOf(current) : "Workspace"} logo={current?.logo} />
            {!short && <span className="trunc">{current ? nameOf(current) : "Sample workspace"}</span>}
          </CrumbLabel>
          <I n="updown" s="xs" />
        </Crumb>
      }
    >
      <MenuLabel>Workspaces</MenuLabel>
      {account.accounts.map((a) => (
        <MenuItem
          key={a.accountId}
          icon={<WsLogo name={nameOf(a)} logo={a.logo} />}
          checked={a.accountId === account.current}
          disabled={isSwitching}
          onSelect={() => a.accountId !== account.current && switchToAccount(a.accountId)}
        >
          {nameOf(a)}
        </MenuItem>
      ))}
      <MenuSep />
      <MenuItem icon="settings" onSelect={() => router.push("/settings/general")}>
        Workspace settings
      </MenuItem>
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
  const { buckets, bucket } = useActiveBucket();
  const { isSwitching, switchingToId, switchToBucket } = useBucketSwitch();
  const account = useAccount();
  const [q, setQ] = useState("");
  const envs = useQuery(orpc.bucket.environments.queryOptions()).data;
  const envOf = (id: string | null) => envs?.find((e) => e.id === id);

  if (buckets && !bucket)
    return account.can("bucket.manage") ? (
      <Crumb onClick={() => router.push("/settings/buckets?add=1")}>
        <CrumbLabel id="crumb-bucket" loading={false}>
          <I n="plus" s="xs" />
          <span className="trunc">Add a bucket</span>
        </CrumbLabel>
      </Crumb>
    ) : null;
  if (!buckets || !bucket)
    return (
      <Crumb cur>
        <CrumbLabel id="crumb-bucket" loading>
          <span className="bdot" style={{ background: "#16a34a" }} />
          <span className="trunc">sample-bucket</span>
        </CrumbLabel>
        <I n="updown" s="xs" />
      </Crumb>
    );
  const shown = buckets.filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase()));
  const switchingTo = switchingToId ? buckets.find((b) => b.id === switchingToId) : undefined;
  return (
    <Menu
      align="start"
      width={260}
      onOpenChange={(o) => !o && setQ("")}
      trigger={
        <Crumb cur aria-haspopup="menu" aria-busy={isSwitching || undefined}>
          <CrumbLabel id="crumb-bucket" loading={false}>
            {isSwitching ? <Spin /> : <span className="bdot" style={{ background: "#16a34a" }} />}
            <span className="trunc">{switchingTo?.name ?? bucket.name}</span>
          </CrumbLabel>
          <I n="updown" s="xs" />
        </Crumb>
      }
    >
      <MenuSearch value={q} onChange={setQ} placeholder="Find a bucket…" />
      {shown.map((b) => (
        <MenuItem
          key={b.id}
          icon={switchingToId === b.id ? <Spin /> : <span className="bdot" style={{ background: "#16a34a" }} />}
          checked={b.id === bucket.id}
          disabled={isSwitching}
          onSelect={() => b.id !== bucket.id && switchToBucket(b.id)}
        >
          {b.name}
          {envOf(b.environmentId) && <EnvTag env={envOf(b.environmentId)} />}
        </MenuItem>
      ))}
      {!shown.length && <MenuLabel>No bucket matches</MenuLabel>}
      {account.can("bucket.manage") && (
        <>
          <MenuSep />
          <MenuItem icon="db" onSelect={() => router.push("/settings/buckets")}>
            Manage buckets
          </MenuItem>
          <MenuItem icon="plus" onSelect={() => router.push("/settings/buckets?add=1")}>
            Add a bucket
          </MenuItem>
        </>
      )}
    </Menu>
  );
}
