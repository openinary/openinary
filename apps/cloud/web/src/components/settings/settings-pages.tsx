"use client";

import { useDashboard } from "@openinary/dashboard";
import type { Action } from "cloud-server/permissions";

import {
  AppearanceSettings,
  GeneralSettings,
  MembersSettings,
  ProfileSettings,
} from "@/components/settings/account-pages";
import { ActivityTab } from "@/components/settings/activity-tab";
import { ApiKeysTab } from "@/components/settings/api-keys-tab";
import { BillingTab } from "@/components/settings/billing-tab";
import { BucketsTab } from "@/components/settings/buckets-tab";
import { McpTab } from "@/components/settings/mcp-tab";
import { useAccount } from "@/hooks/use-account";

/**
 * Every /settings/<tab> on Cloud. The sidebar groups live in app-sidebar.tsx
 * (useSettingsGroups); this is what each route renders.
 */
export const SETTINGS_PAGES = [
  { value: "profile", page: ProfileSettings },
  { value: "appearance", page: AppearanceSettings },
  { value: "general", page: GeneralSettings },
  { value: "members", page: MembersSettings },
  { value: "buckets", page: BucketsTab },
  { value: "activity", page: ActivityTab },
  { value: "api-keys", page: ApiKeysTab, requires: "apiKey.manage" },
  { value: "billing", page: BillingTab, requires: "billing" },
  { value: "mcp", page: McpTab },
] as const satisfies readonly { value: string; page: React.ComponentType; requires?: Action }[];

export function Settings({ tab }: { tab: string }) {
  const { notFound } = useDashboard();
  const account = useAccount();
  const entry = SETTINGS_PAGES.find((p) => p.value === tab);
  // Hidden rather than refused: the server enforces it. Unfiltered until the
  // role is known, so a direct link never 404s on load.
  if (!entry || (account.loaded && "requires" in entry && !account.can(entry.requires))) return notFound();
  return <entry.page />;
}
