"use client";

import { I } from "@openinary/dashboard";
import { UPGRADE_PLAN } from "@openinary/plans";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/lib/nav";

import { useAccount } from "@/hooks/use-account";
import { isMeteredPlan } from "@/lib/usage";
import { orpc } from "@/utils/orpc";

const DAY_MS = 86_400_000;

/**
 * Free accounts whose CDN requests are used up: every public URL answers 402
 * until the period resets, which is the one limit that takes the customer's
 * site down. The red bar, the sidebar count and the Home row all read this.
 */
export function useCdnBlock() {
  const usage = useQuery(orpc.usage.get.queryOptions());
  const b = usage.data?.features.cdn_requests;
  const blocked =
    !!usage.data && !isMeteredPlan(usage.data.planId) && !!b && !b.unlimited && b.granted > 0 && b.used >= b.granted;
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
    resetsAt: b?.resetsAt ?? null,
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

/** The app-wide red bar above the sidebar and the page. */
export function CdnLimitBar() {
  const block = useCdnBlock();
  const canBill = useAccount().can("billing");
  if (!block) return null;
  return (
    <div className="cd" role="alert">
      <I n="alert" s="s" />
      <span>
        <b>Files not loading</b>
        {block.since !== null && (
          <>
            {" "}
            <span className="op">for</span> <span className="live">{elapsed(Date.now() - block.since)}</span>
          </>
        )}
      </span>
      {!!block.refused && (
        <>
          <span className="sep2 hide-n" />
          <span className="hide-n">
            <span className="live">{block.refused.toLocaleString("en-US")}</span>{" "}
            <span className="op">requests refused</span>
          </span>
        </>
      )}
      {block.resetsAt && (
        <>
          <span className="sep2 hide-n" />
          <span className="hide-n op">Free plan resets {shortDay(block.resetsAt)}</span>
        </>
      )}
      {canBill && (
        <Link className="btn sm" href="/settings/billing?upgrade=cdn_bar">
          <I n="zap" />
          {UPGRADE_PLAN.cta}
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
