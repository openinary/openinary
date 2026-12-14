"use client";

// The display helpers the v3.1 primitives (@openinary/dashboard) don't cover.

import { Badge, Sk, Spin } from "@openinary/dashboard";
import { useIsRestoring } from "@tanstack/react-query";
import type * as React from "react";
import { unclaimedAgent } from "@/lib/utils";

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}

/**
 * Which of the two things is on screen: an answer just fetched, or the last
 * one while a fresh one is on its way.
 *
 * Every page here draws from cache the moment it mounts (including a cache
 * restored from sessionStorage after a reload), so "when was this true?" is
 * answered out loud, with a timestamp: the reader is usually comparing it
 * against something a customer told them.
 *
 * Renders nothing before the first answer: the skeleton is already saying it.
 */
export function Freshness({
  isFetching,
  updatedAt,
}: {
  isFetching: boolean;
  /** react-query's `dataUpdatedAt`: epoch ms, 0 until something loads. */
  updatedAt: number;
}) {
  if (!updatedAt) return null;
  const at = new Date(updatedAt).toLocaleTimeString(undefined, { timeStyle: "short" });
  return (
    // Announced: on a slow upstream this is the only thing that changes.
    <span aria-live="polite" className="f num" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
      {isFetching ? (
        <>
          <Spin dark />
          Refreshing data from {at}
        </>
      ) : (
        <>Updated {at}</>
      )}
    </span>
  );
}

/**
 * First paint only. Silent while the sessionStorage cache is still being read:
 * a skeleton replaced a frame later by data already on this machine is the
 * flicker the cache exists to remove.
 */
export function LoadingRows({ rows = 5 }: { rows?: number }) {
  if (useIsRestoring()) return null;
  return (
    <div className="card" aria-busy>
      {Array.from({ length: rows }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length placeholders
        <div key={index} className="row">
          <Sk w={`${40 + ((index * 17) % 40)}%`} h={11} />
        </div>
      ))}
    </div>
  );
}

/**
 * What a page shows while it has no data yet: the error if the fetch failed,
 * otherwise placeholders. A refetch failing behind data already on screen is a
 * toast (see utils/orpc.ts) instead.
 */
export function NoData({ error, rows }: { error: Error | null; rows?: number }) {
  return error ? <Empty>{error.message}</Empty> : <LoadingRows rows={rows} />;
}

/**
 * Every status is a badge with a dot, as in the web app. Normal states are a
 * neutral badge (green or grey dot); only what needs acting on (bad: red,
 * warn: amber) tints the whole badge.
 */
export function Dot({ tone, children }: { tone: "bad" | "warn" | "ok" | "off"; children: React.ReactNode }) {
  const c = { bad: "var(--red)", warn: "var(--amber)", ok: "var(--green)", off: "var(--ink4)" }[tone];
  return (
    <Badge dot={c} className={tone === "bad" ? "red" : tone === "warn" ? "amber" : undefined}>
      {children}
    </Badge>
  );
}

/** Account state on the lists: only what is off gets a badge. */
export function AccountState({
  user,
  withDeadline,
}: {
  user: { email: string; createdAt: string | Date; suspended?: boolean | null; banned?: boolean | null };
  /** The fiche says when an unclaimed agent account goes. */
  withDeadline?: (at: Date) => string;
}) {
  const agent = unclaimedAgent(user.email, user.createdAt);
  return (
    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
      {user.suspended && <Dot tone="bad">Suspended</Dot>}
      {user.banned && <Dot tone="warn">Banned</Dot>}
      {agent ? (
        <Dot tone="warn">Unclaimed agent{withDeadline ? ` · deleted ${withDeadline(agent)}` : ""}</Dot>
      ) : (
        !user.suspended && !user.banned && <Dot tone="ok">Active</Dot>
      )}
    </span>
  );
}
