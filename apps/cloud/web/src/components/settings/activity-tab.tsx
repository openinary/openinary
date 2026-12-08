"use client";

import {
  ActivityScreen,
  type ActLog,
  type LogFilters,
  lastDays,
  splitDelivery,
} from "@openinary/dashboard";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useBucketSwitch } from "@/components/sidebar/bucket-switch-context";
import { isMeteredPlan, usageUsd } from "@/lib/usage";
import { orpc } from "@/utils/orpc";

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? "";
const DAY = 86_400_000;

const NO_FILTERS: LogFilters = {
  period: "24h",
  status: "any",
  cache: null,
  bucketId: null,
  search: null,
};

/**
 * Settings > Activity on Cloud: Autumn's daily usage (usage.history) and the
 * request log from the delivery log in Axiom (usage.deliveries), filtered
 * and paged on the server; Export CSV streams every matching request
 * (GET /api/activity/deliveries.csv).
 */
export function ActivityTab() {
  const router = useRouter();
  const { switchToBucket } = useBucketSwitch();
  const [filters, setFilters] = useState<LogFilters>(NO_FILTERS);
  const log = useInfiniteQuery(
    orpc.usage.deliveries.infiniteOptions({
      input: (cursor: string | null) => ({ ...filters, cursor }),
      initialPageParam: null as string | null,
      getNextPageParam: (page) => page.nextCursor,
      // New requests show up at the top while only the first page is open;
      // refetching several pages would query the log for each of them.
      refetchInterval: (query) =>
        (query.state.data?.pages.length ?? 0) <= 1 ? 15_000 : false,
    }),
  );
  const buckets = useQuery(orpc.bucket.list.queryOptions());
  // Shares its cache with Billing. Cost only on a metered plan: on Free
  // nothing here can cost anything.
  const plan = useQuery(orpc.usage.get.queryOptions());
  const showCost = isMeteredPlan(plan.data?.planId);
  const start = Math.floor(Date.now() / DAY) * DAY - 29 * DAY;
  const history = useQuery(
    orpc.usage.history.queryOptions({ input: { start } }),
  );

  const nameOf = (id: string) =>
    buckets.data?.find((b) => b.id === id)?.name ?? id;
  const days =
    history.data &&
    lastDays(30, (day) => {
      const v =
        history.data.find((h) => Math.floor(h.day / DAY) * DAY === day)
          ?.values ?? {};
      return {
        deliveries: v.cdn_requests ?? 0,
        transforms: v.image_transformations ?? 0,
        video: v.video_processing_seconds ?? 0,
        cost: showCost ? usageUsd(v) : null,
      };
    });

  const deliveries = log.data?.pages.flatMap((page) => page.deliveries);
  const logs: ActLog[] | undefined = deliveries?.map((d) => {
    const { transform, file } = splitDelivery(d.p);
    return {
      id: d.id,
      t: d.t,
      status: d.s,
      path: `/t/${d.p}`,
      file,
      transform,
      kind: d.k,
      bucket: nameOf(d.b),
      cache: d.c,
      url: `${SERVER_URL}/b/${d.b}/t/${d.p}`,
      billed: d.cdn ? "1 CDN request" : "Nothing billed",
    };
  });

  const exportCsv = async () => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters))
      params.set(key, value ?? "");
    const response = await fetch(
      `${SERVER_URL}/api/activity/deliveries.csv?${params}`,
      { credentials: "include" },
    );
    if (!response.ok) throw new Error("Couldn't export the log. Try again.");
    const name =
      response.headers
        .get("Content-Disposition")
        ?.match(/filename="([^"]+)"/)?.[1] ?? "openinary-logs.csv";
    const url = URL.createObjectURL(await response.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };

  return (
    <ActivityScreen
      cloud
      days={days}
      daysLoading={history.isLoading}
      daysError={history.isError ? "Couldn't load the usage." : null}
      onRetryDays={() => void history.refetch()}
      logs={logs}
      logsLoading={log.isLoading}
      logsError={
        log.isError && !log.data ? "Couldn't load the requests." : null
      }
      onRetryLogs={() => void log.refetch()}
      limit={log.data?.pages[0]?.pageSize ?? 100}
      query={{
        filters,
        onFilters: setFilters,
        buckets: (buckets.data ?? []).map((b) => ({ id: b.id, name: b.name })),
        hasMore: log.hasNextPage,
        loadingMore: log.isFetchingNextPage,
        onLoadMore: () => void log.fetchNextPage(),
        onExport: exportCsv,
        retentionDays: log.data?.pages[0]?.retentionDays ?? 30,
      }}
      onOpenAsset={async (l) => {
        const b = deliveries?.find((d) => d.id === l.id)?.b;
        if (b) await switchToBucket(b);
        router.push("/");
      }}
    />
  );
}
