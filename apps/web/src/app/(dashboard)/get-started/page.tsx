"use client";

import { type HomeEvent, HomePage } from "@openinary/dashboard";
import { assertOk, useOpeninary } from "@openinary/ui";
import { useQuery } from "@tanstack/react-query";
import { can } from "shared/permissions";

import { useActiveBucket } from "@/components/active-bucket";
import { useRole } from "@/lib/auth-client";

type HomeResponse = {
  counts: { t: number; d: number }[];
  transformations: number;
  top: { bucket: string; path: string; n: number }[];
  alerts: {
    failedJobs: { count: number; last: number | null };
    unreachable: { id: string; name: string; since: number }[];
  };
};

export default function Page() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const { bucketId } = useActiveBucket();
  const get = async <T,>(path: string): Promise<T> => {
    const res = await fetch(`${apiBaseUrl}${path}`);
    assertOk(res);
    return res.json();
  };

  const summary = useQuery({
    queryKey: ["openinary", "home", apiBaseUrl],
    queryFn: () => get<HomeResponse>("/activity/home"),
    select: (h) => ({
      deliveries: h.counts.map((c) => ({ t: c.t, n: c.d })),
      transformations30: h.transformations,
      top: h.top,
      failedJobs: h.alerts.failedJobs,
      unreachable: h.alerts.unreachable,
    }),
  });
  const events = useQuery({
    queryKey: ["openinary", "home-events", apiBaseUrl],
    queryFn: () => get<{ events: HomeEvent[] }>("/activity/events?limit=5"),
    select: (r) => r.events,
  });
  const role = useRole();
  const buckets = useQuery({
    queryKey: ["openinary", "home-buckets", apiBaseUrl],
    queryFn: () => get<{ buckets: unknown[] }>("/buckets"),
  });

  return (
    <HomePage
      summary={summary}
      events={events}
      bucket={bucketId ?? ""}
      hasBucket={buckets.data ? buckets.data.buckets.length > 0 : buckets.isError ? true : undefined}
      canManageBuckets={role === undefined ? undefined : !!role && can(role, "settings:manage")}
    />
  );
}
