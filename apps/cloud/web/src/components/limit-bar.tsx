"use client";

import { I } from "@openinary/dashboard";
import { useQuery } from "@tanstack/react-query";
import { Link, usePathname } from "@/lib/nav";

import { useAccount } from "@/hooks/use-account";
import { LIMIT_EFFECT, limitPercent, tightestLimit } from "@/lib/usage";
import { orpc } from "@/utils/orpc";

const DAY_MS = 86_400_000;

/**
 * Free accounts whose CDN requests are used up: every public URL answers 402
 * until the period resets, which is the one limit that takes the customer's
 * site down. The red bar, the sidebar count and the Home row all read this.
 */
export function useCdnBlock() {
  const usage = useQuery(orpc.usage.get.queryOptions());
  const limit = tightestLimit(usage.data);
  const blocked = limit?.feature.id === "cdn_requests" && limit.ratio >= 1;
  const refused = useQuery({
    ...orpc.usage.refused.queryOptions(),
    enabled: blocked,
    // The count keeps climbing while visitors hit the 402s.
    refetchInterval: blocked ? 60_000 : false,
  });
  if (!blocked) return null;
  const since = refused.data?.since ?? null;
  const from = since === null ? null : Math.floor(since / DAY_MS) * DAY_MS;
  return {
    since,
    /** Requests refused since the block began (the UTC day it began, to be exact). */
    refused: from === null ? null : (refused.data?.days ?? []).filter((d) => d.day >= from).reduce((a, d) => a + d.n, 0),
    resetsAt: limit.resetsAt,
  };
}

/** "3 d 14 h", "5 h 20 min", "12 min". */
function elapsed(ms: number) {
  const m = Math.max(1, Math.floor(ms / 60_000));
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d) return `${d} d ${h % 24} h`;
  if (h) return `${h} h ${m % 60} min`;
  return `${m} min`;
}

const shortDay = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/**
 * The app-wide bar above the sidebar and the page: red when files stop loading,
 * amber for any other limit. One centred sentence; phones keep its first half.
 */
export function LimitBar() {
  const block = useCdnBlock();
  const limit = tightestLimit(useQuery(orpc.usage.get.queryOptions()).data);
  const canBill = useAccount().can("billing");
  const onUsagePage = usePathname() === "/settings/billing";
  if (!limit) return null;
  const { feature, ratio, resetsAt } = limit;
  const until = resetsAt ? ` until ${shortDay(resetsAt)}` : "";
  const [lead, rest] = block
    ? [
        `Files not loading${block.since === null ? "" : ` for ${elapsed(Date.now() - block.since)}`}.`,
        `Visitors get an error${until}${block.refused ? ` (${block.refused.toLocaleString("en-US")} requests so far)` : ""}.`,
      ]
    : ratio >= 1
      ? [`${feature.label} used up.`, `${LIMIT_EFFECT[feature.id]}${until}.`]
      : [
          `${feature.label} at ${limitPercent(ratio)}.`,
          `At 100%, ${LIMIT_EFFECT[feature.id].charAt(0).toLowerCase()}${LIMIT_EFFECT[feature.id].slice(1)}${until}.`,
        ];
  return (
    <div className={block ? "cd" : "cd warn"} role={block ? "alert" : "status"}>
      <I n={block ? "alert" : "gauge"} s="s" />
      <span>
        <b>{lead}</b> <span className="hide-n">{rest}</span>
      </span>
      {canBill && !onUsagePage && (
        <Link className="btn sm" href="/settings/billing">
          View usage
        </Link>
      )}
    </div>
  );
}

/** Home's red pill in the sidebar: requests refused since the block began. */
export function CdnLimitCount() {
  const block = useCdnBlock();
  if (!block) return null;
  return (
    <span className="count" title={block.since ? `Requests refused since ${shortDay(block.since)}` : undefined}>
      {block.refused ? block.refused.toLocaleString("en-US") : "!"}
    </span>
  );
}
