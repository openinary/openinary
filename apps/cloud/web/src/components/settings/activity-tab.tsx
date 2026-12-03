"use client";

import { ActivityScreen, type ActLog, lastDays, splitDelivery } from "@openinary/dashboard";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { useBucketSwitch } from "@/components/sidebar/bucket-switch-context";
import { isMeteredPlan, usageUsd } from "@/lib/usage";
import { orpc } from "@/utils/orpc";

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? "";
const DAY = 86_400_000;

/** Settings > Activity on Cloud: the request log (usage.activity) and Autumn's daily usage (usage.history). */
export function ActivityTab() {
  const router = useRouter();
  const { switchToBucket } = useBucketSwitch();
  const activity = useQuery({
    ...orpc.usage.activity.queryOptions(),
    // The meter serves the current window out of memory: a refetch always
    // reflects traffic from a second ago.
    refetchInterval: 10_000,
  });
  const buckets = useQuery(orpc.bucket.list.queryOptions());
  // Shares its cache with Billing. Cost only on a metered plan: on Free
  // nothing here can cost anything.
  const plan = useQuery(orpc.usage.get.queryOptions());
  const showCost = isMeteredPlan(plan.data?.planId);
  const start = Math.floor(Date.now() / DAY) * DAY - 29 * DAY;
  const history = useQuery(orpc.usage.history.queryOptions({ input: { start } }));

  const nameOf = (id: string) => buckets.data?.find((b) => b.id === id)?.name ?? id;
  const days =
    history.data &&
    lastDays(30, (day) => {
      const v = history.data.find((h) => Math.floor(h.day / DAY) * DAY === day)?.values ?? {};
      return {
        deliveries: v.cdn_requests ?? 0,
        transforms: v.image_transformations ?? 0,
        video: v.video_processing_seconds ?? 0,
        cost: showCost ? usageUsd(v) : null,
      };
    });

  const logs: ActLog[] | undefined = activity.data?.deliveries.map((d, i) => {
    const { transform, file } = splitDelivery(d.p);
    const billed = [d.cdn ? "1 CDN request" : null, d.img ? "1 transformation" : null].filter(Boolean).join(" + ");
    return {
      id: `${d.t}-${i}`,
      t: d.t,
      status: d.s,
      path: `/t/${d.p}`,
      file,
      transform,
      kind: d.k,
      bucket: nameOf(d.b),
      cache: d.c,
      url: `${SERVER_URL}/b/${d.b}/t/${d.p}`,
      billed: billed || "Nothing billed",
    };
  });

  return (
    <ActivityScreen
      cloud
      days={days}
      daysLoading={history.isLoading}
      daysError={history.isError ? "Couldn't load the usage." : null}
      onRetryDays={() => void history.refetch()}
      logs={logs}
      logsLoading={activity.isLoading}
      logsError={activity.isError ? "Couldn't load the requests." : null}
      onRetryLogs={() => void activity.refetch()}
      limit={activity.data?.limit ?? 500}
      onOpenAsset={async (l) => {
        const b = activity.data?.deliveries.find((d, i) => `${d.t}-${i}` === l.id)?.b;
        if (b) await switchToBucket(b);
        router.push("/");
      }}
    />
  );
}
