"use client";

import { type HomeAlert, HomePage } from "@openinary/dashboard";
import { UPGRADE_PLAN } from "@openinary/plans";
import { useQuery } from "@tanstack/react-query";

import { useCdnBlock } from "@/components/limit-bar";
import { useActiveBucket } from "@/hooks/use-active-bucket";
import { FEATURES, isMeteredPlan, LIMIT_EFFECT, limitPercent, NEAR_LIMIT } from "@/lib/usage";
import { orpc } from "@/utils/orpc";

const MB = 1024 * 1024;
const DAY_MS = 86_400_000;

export function HomeView() {
  const { bucket } = useActiveBucket();
  const summary = useQuery({
    ...orpc.home.summary.queryOptions(),
    select: (h) => {
      const since30 = Date.now() - 30 * DAY_MS;
      return {
        deliveries: h.days?.map((d) => ({ t: d.day, n: d.deliveries })) ?? null,
        transformations30: h.days
          ? h.days.filter((d) => d.day >= since30).reduce((a, d) => a + d.transformations, 0)
          : null,
        top: h.top,
        failedJobs: h.alerts.failedJobs,
        unreachable: h.alerts.unreachable,
      };
    },
  });
  const events = useQuery({
    ...orpc.home.events.queryOptions({ input: { limit: 5 } }),
    select: (r) => r.events,
  });
  const usage = useQuery(orpc.usage.get.queryOptions());
  const block = useCdnBlock();
  // Whatever the plan, so the red days stay on the chart once pay as you go ends the block.
  const refused = useQuery({
    ...orpc.usage.refused.queryOptions(),
    select: (r) => r.days.map((d) => ({ t: d.day, n: d.n })),
  });

  const storage = usage.data?.features.storage_mb;
  const storagePlan =
    storage && !storage.unlimited && storage.granted > 0 ? { used: storage.used * MB, cap: storage.granted * MB } : null;

  // A plan limit close (90 % and up), or a payment that didn't go through.
  const alerts: HomeAlert[] = [];
  if (usage.data?.pastDue) {
    alerts.push({
      key: "past-due",
      tone: "red",
      icon: "card",
      text: "Your last payment didn’t go through",
      action: { label: "Update", href: "/settings/billing" },
    });
  }
  for (const f of FEATURES) {
    const b = usage.data?.features[f.id as keyof typeof usage.data.features];
    if (!b || b.unlimited || b.granted <= 0 || b.used / b.granted < NEAR_LIMIT) continue;
    const resets = f.resets && b.resetsAt ? `Resets ${new Date(b.resetsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : undefined;
    // Not a limit near but the customer's files returning errors: first, and red.
    if (f.id === "cdn_requests" && block) {
      alerts.unshift({
        key: "limit-cdn_requests",
        tone: "red",
        icon: "gauge",
        text: "CDN requests used up: your files return an error",
        when: resets,
        action: { label: UPGRADE_PLAN.cta, href: "/settings/billing?upgrade=cdn_home", pri: true },
      });
      continue;
    }
    const usedUp = b.used >= b.granted && !isMeteredPlan(usage.data?.planId);
    alerts.push({
      key: `limit-${f.id}`,
      tone: "amber",
      icon: "gauge",
      text: usedUp
        ? `${f.label} used up: ${LIMIT_EFFECT[f.id].toLowerCase()}`
        : `${f.label} at ${limitPercent(b.used / b.granted)} of your plan`,
      when: resets,
      action: { label: "Review", href: "/settings/billing" },
    });
  }

  return (
    <HomePage
      summary={summary}
      events={events}
      bucket={bucket?.id ?? ""}
      storagePlan={storagePlan}
      alerts={alerts}
      refused={refused.data}
    />
  );
}
