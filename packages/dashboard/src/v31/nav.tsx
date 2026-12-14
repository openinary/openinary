"use client";

/**
 * The navigation both products share: the app links (Home, Assets, Build),
 * the page titles the breadcrumb shows, and the ⌘K palette over them.
 */
import { openQuickActions, type QuickAction, QuickActions, useOpeninary } from "@openinary/ui";
import { BookOpen, Upload } from "lucide-react";

import { useDashboard } from "../adapter";
import { NavGroup, NavLink, type SettingsNavItem } from "./shell";

export const ROUTES = {
  home: "/get-started",
  assets: "/",
  integrate: "/get-started/integrate",
  images: "/get-started/images",
  videos: "/get-started/videos",
} as const;

/** Breadcrumb titles by path. Settings pages come from the settings groups. */
const TITLES: [string, string, "build" | null][] = [
  ["/get-started/integrate", "Integrate", "build"],
  ["/get-started/images", "Images", "build"],
  ["/get-started/videos", "Videos", "build"],
  ["/get-started", "Home", null],
  // Cloud's OAuth consent for MCP agents.
  ["/oauth/consent", "Connect an agent", null],
];

export function pageOf(pathname: string, uploaderHref: string, settings: SettingsNavItem[]) {
  if (pathname === uploaderHref) return { title: "Uploader", group: "build" as const, settings: false };
  const s = settings.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  if (s) return { title: s.title, group: null, settings: true };
  if (pathname.startsWith("/settings")) return { title: "Settings", group: null, settings: true };
  const t = TITLES.find(([p]) => pathname === p || pathname.startsWith(`${p}/`));
  if (t) return { title: t[1], group: t[2], settings: false };
  return { title: "Assets", group: null, settings: false };
}

/** Home and Assets, then the Build group. `homeTag` sits at the end of Home's row (Cloud: requests refused at a limit). */
export function AppNavLinks({ uploaderHref, homeTag }: { uploaderHref: string; homeTag?: React.ReactNode }) {
  return (
    <>
      <NavLink href={ROUTES.home} icon="home" exact tag={homeTag}>
        Home
      </NavLink>
      <NavLink href={ROUTES.assets} icon="assets" exact>
        Assets
      </NavLink>
      <NavGroup label="Build" id="build">
        <NavLink href={ROUTES.integrate} icon="integrate">
          Integrate
        </NavLink>
        <NavLink href={ROUTES.images} icon="image">
          Images
        </NavLink>
        <NavLink href={ROUTES.videos} icon="video">
          Videos
        </NavLink>
        <NavLink href={uploaderHref} icon="uploader">
          Uploader
        </NavLink>
      </NavGroup>
    </>
  );
}

/** ⌘K: every page of the sidebar and of settings, plus Upload and the docs. */
export function Palette({ uploaderHref, settings }: { uploaderHref: string; settings: SettingsNavItem[] }) {
  const { useRouter, docsUrl } = useDashboard();
  const router = useRouter();
  const { readOnly } = useOpeninary();
  const go = (href: string) => () => router.push(href);
  const actions: QuickAction[] = [
    ...(readOnly
      ? []
      : [{ label: "Upload files", group: "Actions", icon: Upload, onSelect: go("/?upload=true") }]),
    { label: "Home", group: "Pages", onSelect: go(ROUTES.home) },
    { label: "Assets", group: "Pages", onSelect: go(ROUTES.assets) },
    { label: "Integrate", group: "Build", onSelect: go(ROUTES.integrate) },
    { label: "Images", group: "Build", onSelect: go(ROUTES.images) },
    { label: "Videos", group: "Build", onSelect: go(ROUTES.videos) },
    { label: "Uploader", group: "Build", onSelect: go(uploaderHref) },
    ...settings.map((s) => ({ label: s.title, group: "Settings", onSelect: go(s.href) })),
    {
      label: "Documentation",
      group: "Help",
      icon: BookOpen,
      onSelect: () => window.open(docsUrl, "_blank", "noreferrer"),
    },
  ];
  return <QuickActions bare actions={actions} />;
}

export { openQuickActions };
