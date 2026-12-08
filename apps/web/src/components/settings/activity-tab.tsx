"use client";

import { ActivityScreen, type ActLog, lastDays, splitDelivery, useBuckets, useDeliveryBase } from "@openinary/dashboard";
import { assertOk, useOpeninary } from "@openinary/ui";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useActiveBucket } from "@/components/active-bucket";
import { useSettingsGroups } from "@/components/sidebar/app-sidebar";

// Wire format: single-letter keys, see apps/api/src/utils/activity-log.ts.
type Delivery = {
  t: number;
  p: string;
  k: "image" | "video" | "other";
  s: number;
  b?: string;
  c?: ActLog["cache"];
  z?: number;
  ms?: number;
  ua?: string;
  ref?: string;
  rid?: string;
};
type Body = {
  deliveries: Delivery[];
  limit: number;
  daily?: { day: number; bucket: string; d: number; x: number }[];
  video?: { day: number; s: number }[];
};

/** Settings > Activity on a self-hosted instance: GET /activity, read at the root. */
export function ActivityTab() {
  const router = useRouter();
  const { apiBaseUrl, fetch } = useOpeninary();
  const { setBucketId } = useActiveBucket();
  const root = apiBaseUrl.replace(/\/b\/[^/]+\/?$/, "");
  const deliveryRoot = useDeliveryBase()?.replace(/\/b\/[^/]+$/, "") ?? null;
  const buckets = useBuckets();
  const [bucket, setBucket] = useState<string | null>(null);
  const logExport = useSettingsGroups().some((g) => g.items.some((i) => i.href === "/settings/log-export"));

  const activity = useQuery({
    queryKey: ["openinary", "activity", root],
    queryFn: async (): Promise<Body> => {
      const res = await fetch(`${root}/activity`);
      assertOk(res);
      return res.json();
    },
    refetchInterval: 10_000,
  });

  // "" in the log is the default bucket: the root routes.
  const list = buckets.data ?? [];
  const defaultName = list.find((b) => b.isDefault)?.name ?? "This server's disk";
  const nameOf = (id: string | undefined) => (!id ? defaultName : (list.find((b) => b.id === id)?.name ?? id));
  const options = [
    { id: "", name: defaultName },
    ...list.filter((b) => !b.isDefault).map((b) => ({ id: b.id, name: b.name })),
  ];

  const data = activity.data;
  const days =
    data &&
    lastDays(30, (day) => {
      const rows = (data.daily ?? []).filter((r) => r.day === day && (bucket === null || r.bucket === bucket));
      return {
        deliveries: rows.reduce((a, r) => a + r.d, 0),
        transforms: rows.reduce((a, r) => a + r.x, 0),
        // Not split by bucket: a job doesn't say which one it read.
        video: data.video?.find((v) => v.day === day)?.s ?? 0,
      };
    });

  const logs: ActLog[] | undefined = data?.deliveries.map((d, i) => {
    const { transform, file } = splitDelivery(d.p);
    return {
      id: d.rid ?? `${d.t}-${i}`,
      t: d.t,
      status: d.s,
      path: `/t/${d.p}`,
      file,
      transform,
      kind: d.k,
      bucket: nameOf(d.b),
      cache: d.c ?? null,
      size: d.z ?? null,
      ms: d.ms ?? null,
      ua: d.ua ?? null,
      ref: d.ref ?? null,
      rid: d.rid ?? null,
      url: deliveryRoot ? `${deliveryRoot}${d.b ? `/b/${d.b}` : ""}/t/${d.p}` : null,
    };
  });

  return (
    <ActivityScreen
      cloud={false}
      days={days}
      daysLoading={activity.isLoading}
      daysError={activity.isError ? "Couldn't load the activity." : null}
      onRetryDays={() => void activity.refetch()}
      buckets={options}
      bucket={bucket}
      onBucket={setBucket}
      logs={logs}
      logsLoading={activity.isLoading}
      logsError={activity.isError ? "Couldn't load the requests." : null}
      onRetryLogs={() => void activity.refetch()}
      limit={data?.limit ?? 500}
      logExportHref={logExport ? "/settings/log-export" : undefined}
      onOpenAsset={(l) => {
        const id = data?.deliveries.find((d, i) => (d.rid ?? `${d.t}-${i}`) === l.id)?.b;
        setBucketId(id || null);
        router.push("/");
      }}
    />
  );
}
