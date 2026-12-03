import { redirect } from "next/navigation";

import { Settings } from "@/components/settings/settings-pages";

/** Old tab names, kept working for bookmarks and links in emails. */
const RENAMED: Record<string, string> = {
  account: "profile",
  workspace: "general",
  users: "members",
  team: "members",
  logs: "activity",
  // Storage lives in each bucket's details now.
  storage: "buckets",
};

export default async function Page({
  params,
}: {
  params: Promise<{ tab: string }>;
}) {
  const { tab } = await params;
  if (Object.prototype.hasOwnProperty.call(RENAMED, tab)) redirect(`/settings/${RENAMED[tab]}`);
  return <Settings tab={tab} />;
}
