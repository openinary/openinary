import { redirect } from "next/navigation";

import { Settings } from "@/components/settings/settings-pages";

export default async function Page({
  params,
}: {
  params: Promise<{ tab: string }>;
}) {
  const { tab } = await params;
  // Storage lives in each bucket's details now.
  if (tab === "storage") redirect("/settings/buckets");
  return <Settings tab={tab} />;
}
