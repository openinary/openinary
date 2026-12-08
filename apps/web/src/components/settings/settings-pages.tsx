"use client";

import { useDashboard } from "@openinary/dashboard";
import { type Action, can } from "shared/permissions";

import { ApiKeyManager } from "@/components/api-key-manager";
import { ActivityTab } from "@/components/settings/activity-tab";
import { BucketsTab } from "@/components/settings/buckets-tab";
import { InstanceTab } from "@/components/settings/instance-tab";
import { LogExportTab } from "@/components/settings/log-export-tab";
import {
  AppearanceSettings,
  GeneralSettings,
  MembersSettings,
  ProfileSettings,
} from "@/components/settings/account-pages";
import { useRole } from "@/lib/auth-client";

/**
 * Every /settings/<tab> of a self-hosted instance. The sidebar groups live in
 * app-sidebar.tsx (useSettingsGroups); this is what each route renders.
 */
export const SETTINGS_PAGES: { value: string; page: React.ComponentType; requires?: Action }[] = [
  { value: "profile", page: ProfileSettings },
  { value: "appearance", page: AppearanceSettings },
  { value: "general", page: GeneralSettings, requires: "settings:manage" },
  { value: "members", page: MembersSettings, requires: "users:manage" },
  { value: "buckets", page: BucketsTab },
  { value: "activity", page: ActivityTab },
  { value: "api-keys", page: ApiKeyManager, requires: "apiKeys:manage" },
  { value: "log-export", page: LogExportTab, requires: "settings:manage" },
  { value: "instance", page: InstanceTab, requires: "settings:manage" },
];

export function Settings({ tab }: { tab: string }) {
  const { notFound } = useDashboard();
  const role = useRole();
  const entry = SETTINGS_PAGES.find((p) => p.value === tab);
  // Hidden rather than refused: the API and Better Auth enforce it. Unfiltered
  // until the role is known, so a direct link never 404s on load.
  if (!entry || (role !== undefined && entry.requires && !can(role, entry.requires))) return notFound();
  return <entry.page />;
}
