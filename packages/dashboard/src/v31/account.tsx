"use client";

/**
 * The account row at the bottom of the sidebar and its menu (prototype H30):
 * who is signed in, their pages, the theme, help, sign out. Both products.
 */
import { DOCS_SITE_URL, REPO_URL } from "@openinary/site";
import { CHANGELOG_URL } from "@openinary/site/changelog";
import { useTheme } from "next-themes";
import { useEffect } from "react";

import { useDashboard } from "../adapter";
import { useHydrated } from "../hooks/use-hydrated";
import { MenuItem, MenuSeg, MenuSep } from "./overlays";
import { Avatar } from "./primitives";
import { AccountRow } from "./shell";

const THEMES = [
  ["light", "sun", "Light"],
  ["dark", "moon", "Dark"],
  ["system", "monitor", "System"],
] as const;

export function AccountMenu({
  name,
  email,
  image,
  profileHref,
  settingsHref,
  version,
  onHelp,
  onSignOut,
}: {
  /** The Profile page, where the product has one. */
  profileHref?: string;
  name: string;
  email?: string | null;
  image?: string | null;
  /** Where Settings (and ⌘,) lead. */
  settingsHref: string;
  /** Shown next to What's new. */
  version?: string | null;
  /** Help and feedback in-app (Cloud's support chat); GitHub Discussions otherwise. */
  onHelp?: () => void;
  onSignOut: () => void;
}) {
  const { useRouter } = useDashboard();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();

  // ⌘, opens settings, as in most apps.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        router.push(settingsHref);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [router, settingsHref]);

  return (
    <AccountRow name={name} email={email} image={image}>
      <div className="mh" style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 8px 8px" }}>
        <Avatar name={name} image={image} />
        <span style={{ lineHeight: 1.3, minWidth: 0 }}>
          <b className="trunc" style={{ fontWeight: 500, display: "block" }}>
            {name}
          </b>
          {email && <span className="f trunc" style={{ display: "block" }}>{email}</span>}
        </span>
      </div>
      <MenuSep />
      {profileHref && (
        <MenuItem icon="user" onSelect={() => router.push(profileHref)}>
          Profile
        </MenuItem>
      )}
      <MenuItem icon="palette" onSelect={() => router.push("/settings/appearance")}>
        Appearance
      </MenuItem>
      <MenuItem icon="settings" kbd="⌘ ," onSelect={() => router.push(settingsHref)}>
        Settings
      </MenuItem>
      <MenuSeg label="Theme" value={hydrated ? (theme ?? "system") : undefined} options={THEMES} onChange={setTheme} />
      <MenuSep />
      <MenuItem icon="docs" href={DOCS_SITE_URL} external>
        Docs
      </MenuItem>
      <MenuItem icon="sparkles" href={CHANGELOG_URL} external kbd={version ?? undefined}>
        What’s new
      </MenuItem>
      {onHelp ? (
        <MenuItem icon="help" onSelect={onHelp}>
          Help and feedback
        </MenuItem>
      ) : (
        <MenuItem icon="help" href={`${REPO_URL}/discussions`} external>
          Help and feedback
        </MenuItem>
      )}
      <MenuSep />
      <MenuItem icon="logout" onSelect={onSignOut}>
        Sign out
      </MenuItem>
    </AccountRow>
  );
}
