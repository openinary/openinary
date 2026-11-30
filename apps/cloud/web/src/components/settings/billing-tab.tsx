"use client";

import {
  Button,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  Tabs,
  TabsList,
  TabsTab,
} from "@openinary/ui";
import { PLANS, UPGRADE_PLAN } from "@openinary/plans";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ExternalLink, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { Skeleton } from "skullet/react";
import { UpgradeDialog } from "@/components/settings/upgrade-dialog";
import { useAccount } from "@/hooks/use-account";
import {
  trackPaywallClosed,
  trackPaywallViewed,
  trackPurchaseStarted,
} from "@/lib/analytics";
import {
  FEATURES,
  formatUsd,
  isMeteredPlan,
  overageUsd,
  overUnits,
  planMonthly,
  usageUsd,
} from "@/lib/usage";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

type Feature = (typeof FEATURES)[number];
type FeatureId = Feature["id"];

const PAID = PLANS[UPGRADE_PLAN.id];
const FREE = PLANS.free;

// Accounts created before the Pay as you go release keep their larger Free
// allowances until this date, then move to the catalog's (2026-11-28, #252).
const EARLY_ALLOWANCES_END = Date.UTC(2027, 0, 5);

// CDN hits still reach the billing ledger on a one-minute timer so serving an
// asset never waits on a usage write, but the figure shown here folds in the
// meter's unflushed count (see apps/cloud/server/worker/rpc/usage.ts), so it is
// current even though the ledger behind it is not yet.
const HINTS: Partial<Record<FeatureId, string>> = {
  cdn_requests:
    "Counted as assets are served, including traffic from the last few seconds. Logs has the individual deliveries behind this number.",
  video_processing_seconds:
    "Based on how long the transform actually took to run, not the length of the video. A short edit on a long file costs little.",
  image_transformations:
    "Based on the number of transformations; cached assets are not counted.",
};

const DAY = 86_400_000;
// A day or two of traffic says little about a month: below this, projecting
// would turn one busy afternoon into an alarming number.
const MIN_DAYS_TO_PROJECT = 2;

/**
 * The same moment one month earlier, clamped to the end of a shorter month the
 * way billing anchors are: a period ending Oct 31 began Sep 30, where a bare
 * setMonth would overflow to Oct 1.
 */
function monthBefore(ms: number) {
  const date = new Date(ms);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() - 1);
  const lastDay = new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0,
  ).getDate();
  date.setDate(Math.min(day, lastDay));
  return date.getTime();
}

// Autumn timestamps are epoch milliseconds.
const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// "Image transformations" -> "image transformations", "CDN requests" stays.
const inSentence = (label: string) =>
  label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());

const capitalize = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " ");

const amountOf = (feature: Feature, n: number) =>
  feature.id === "image_transformations" || feature.id === "cdn_requests"
    ? `${feature.format(n)} ${inSentence(feature.label)}`
    : `${feature.format(n)} of ${inSentence(feature.label)}`;

const perUnit = (feature: Feature) => feature.price.replace(" / ", " per ");

/** What a feature costs at its unit price: storage per month held. */
const costOf = (feature: Feature, used: number) => used * feature.rate;

// Only a capped plan warns. Past the included usage on Pay as you go is the
// plan working as sold, so it stays neutral everywhere on this page.
type Tone = "neutral" | "warning" | "danger";
const TONE_TEXT: Record<Tone, string> = {
  neutral: "",
  warning: "text-ds-amber",
  danger: "text-ds-red",
};
const TONE_STROKE: Record<Tone, string> = {
  neutral: "stroke-ds-faint",
  warning: "stroke-ds-amber",
  danger: "stroke-ds-red",
};
const TONE_DOT: Record<Tone, string> = {
  neutral: "border-ds-faint",
  warning: "border-ds-amber",
  danger: "border-ds-red",
};
const TONE_ROW: Record<Tone, string> = {
  neutral: "bg-ds-subtle",
  warning: "bg-ds-amber/12",
  danger: "bg-ds-red/12",
};
const TONE_BANNER: Record<Tone | "info", string> = {
  neutral: "bg-ds-subtle shadow-[0_0_0_1px_var(--ds-border)]",
  info: "bg-ds-blue/6 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ds-blue)_20%,transparent)]",
  warning:
    "bg-ds-amber/6 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ds-amber)_22%,transparent)]",
  danger:
    "bg-ds-red/6 shadow-[0_0_0_1px_color-mix(in_srgb,var(--ds-red)_25%,transparent)]",
};
const TONE_TITLE: Record<Tone | "info", string> = {
  neutral: "text-foreground",
  info: "text-ds-accent",
  warning: "text-ds-amber",
  danger: "text-ds-red",
};

type Point = { t: number; v: number };
type ChartLine = { v: number; label: string; tone: Tone; future?: boolean };

/**
 * The period on one axis: the line so far, a dashed run to where the current
 * pace lands, reference lines (an allowance, the included usage) and one
 * marker for the moment that matters. Drawn in a 0-100 viewBox stretched to
 * fit; dots and labels are HTML so they keep their shape at any width.
 */
function PeriodChart({
  points,
  start,
  end,
  projection,
  hold,
  lines,
  marker,
  format,
}: {
  points: Point[];
  start: number;
  end: number;
  /** Where the dashed run ends: the end of the period, or a pause. */
  projection: Point | null;
  /** A capped allowance: flat from where it paused to the end. */
  hold: (Point & { tone: Tone }) | null;
  lines: ChartLine[];
  marker: (Point & { label: string; tone: Tone }) | null;
  format: (value: number) => string;
}) {
  const last = points[points.length - 1];
  const top =
    Math.max(
      ...points.map((p) => p.v),
      projection?.v ?? 0,
      ...lines.map((l) => l.v),
    ) * 1.15 || 1;
  const x = (t: number) =>
    Math.min(100, Math.max(0, ((t - start) / (end - start)) * 100));
  const y = (v: number) => 100 - (v / top) * 100;
  const line = points
    .map((p, i) => `${i ? "L" : "M"}${x(p.t)},${y(p.v)}`)
    .join(" ");
  const ticks: number[] = [];
  for (let t = start; t < end - 5 * DAY; t += 7 * DAY) ticks.push(t);
  ticks.push(end);
  const projectionAtEnd = projection && projection.t >= end;

  // Hover reads one day at a time: the point closest to the pointer, its
  // own day's usage and the running total. The first point is the period's
  // start, which has nothing to say.
  const [hover, setHover] = useState<number | null>(null);
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const t = start + ((event.clientX - box.left) / box.width) * (end - start);
    if (points.length < 2 || t > last.t + DAY / 2) return setHover(null);
    let best = 1;
    for (let i = 2; i < points.length; i++) {
      if (Math.abs(points[i].t - t) <= Math.abs(points[best].t - t)) best = i;
    }
    setHover(best);
  };
  const hovered = hover !== null ? points[hover] : null;
  const hoverLeft = hovered ? x(hovered.t) : 0;

  return (
    <div>
      <div className="flex gap-3">
        <div
          className="relative h-52 flex-1"
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHover(null)}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            aria-hidden="true"
          >
            <path
              d={`${line} L${x(last.t)},100 L${x(points[0].t)},100 Z`}
              className="fill-foreground/5"
            />
            <line
              x1="0"
              x2="100"
              y1="100"
              y2="100"
              className="stroke-border"
              vectorEffect="non-scaling-stroke"
            />
            {lines.map((l) => (
              <line
                key={l.label}
                x1="0"
                x2="100"
                y1={y(l.v)}
                y2={y(l.v)}
                className={l.future ? "stroke-ds-blue" : TONE_STROKE[l.tone]}
                strokeDasharray="2 4"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {hold && (
              <line
                x1={x(hold.t)}
                x2="100"
                y1={y(hold.v)}
                y2={y(hold.v)}
                className={TONE_STROKE[hold.tone]}
                strokeWidth={2}
                strokeOpacity={0.45}
                vectorEffect="non-scaling-stroke"
              />
            )}
            {projection && (
              <line
                x1={x(last.t)}
                y1={y(last.v)}
                x2={x(projection.t)}
                y2={y(projection.v)}
                className="stroke-muted-foreground"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
            )}
            <path
              d={line}
              fill="none"
              className="stroke-foreground/80"
              strokeWidth={1.75}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-background"
            style={{ left: `${x(last.t)}%`, top: `${y(last.v)}%` }}
          />
          {projectionAtEnd && (
            <span
              className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted-foreground"
              style={{ left: "100%", top: `${y(projection.v)}%` }}
            />
          )}
          {marker && (
            <>
              <span
                className={cn(
                  "absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-background",
                  TONE_DOT[marker.tone],
                )}
                style={{ left: `${x(marker.t)}%`, top: `${y(marker.v)}%` }}
              />
              <span
                className={cn(
                  "absolute -translate-y-[calc(100%+8px)] whitespace-nowrap rounded-[6px] bg-card px-1.5 py-0.5 text-xs",
                  marker.tone === "neutral"
                    ? "text-muted-foreground"
                    : TONE_TEXT[marker.tone],
                  x(marker.t) > 70 && "-translate-x-full",
                )}
                style={{ left: `${x(marker.t)}%`, top: `${y(marker.v)}%` }}
              >
                {marker.label}
              </span>
            </>
          )}
          {hovered && hover !== null && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-px bg-ds-border-strong"
                style={{ left: `${hoverLeft}%` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-background"
                style={{ left: `${hoverLeft}%`, top: `${y(hovered.v)}%` }}
              />
              <div
                role="tooltip"
                className={cn(
                  "pointer-events-none absolute top-2 z-10 flex w-44 flex-col gap-1.5 rounded-[10px] bg-popover px-3 py-2.5 text-[12.5px] shadow-(--ds-pop-shadow)",
                  hoverLeft > 70
                    ? "-translate-x-[calc(100%+12px)]"
                    : "translate-x-3",
                )}
                style={{ left: `${hoverLeft}%` }}
              >
                <span className="text-muted-foreground">
                  {hover === points.length - 1
                    ? `Today, ${shortDate(hovered.t)}`
                    : shortDate(hovered.t - 1)}
                </span>
                <span className="flex justify-between gap-3 tabular-nums">
                  <span className="text-muted-foreground">That day</span>
                  <span className="font-medium">
                    {format(Math.max(0, hovered.v - points[hover - 1].v))}
                  </span>
                </span>
                <span className="flex justify-between gap-3 tabular-nums">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-medium">{format(hovered.v)}</span>
                </span>
              </div>
            </>
          )}
        </div>
        <div className="relative w-24 shrink-0 text-[11px] text-muted-foreground tabular-nums">
          {lines.map((l) => (
            <span
              key={l.label}
              className={cn(
                "absolute -translate-y-1/2 truncate",
                !l.future && TONE_TEXT[l.tone],
              )}
              style={{ top: `${y(l.v)}%` }}
            >
              {l.label}
            </span>
          ))}
          {projectionAtEnd && (
            <span
              className="absolute -translate-y-1/2 truncate"
              style={{ top: `${y(projection.v)}%` }}
            >
              {format(projection.v)}
            </span>
          )}
        </div>
      </div>
      <div className="relative mt-2 mr-27 h-4 text-[11px] text-muted-foreground">
        {ticks.map((t, i) => (
          <span
            key={t}
            className={cn(
              "absolute whitespace-nowrap",
              i === 0
                ? ""
                : i === ticks.length - 1
                  ? "-translate-x-full"
                  : "-translate-x-1/2",
            )}
            style={{ left: `${x(t)}%` }}
          >
            {shortDate(t)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: Tone;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-5 py-4">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "truncate font-semibold text-[22px]/7 tabular-nums tracking-[-0.01em]",
          TONE_TEXT[tone],
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function Banner({
  tone,
  title,
  children,
  action,
}: {
  tone: Tone | "info";
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex items-center justify-between gap-6 rounded-[14px] px-4 py-3.5",
        TONE_BANNER[tone],
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {tone === "neutral" || tone === "info" ? (
          <Info className={cn("mt-0.5 size-4 shrink-0", TONE_TITLE[tone])} />
        ) : (
          <AlertTriangle
            className={cn("mt-0.5 size-4 shrink-0", TONE_TITLE[tone])}
          />
        )}
        <div className="min-w-0 text-[13px]/5">
          <p className={cn("font-medium text-[14px]/5", TONE_TITLE[tone])}>
            {title}
          </p>
          <p className="text-ds-secondary">{children}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

type Tab = "spend" | FeatureId;

export function BillingTab() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError } = useQuery(orpc.usage.get.queryOptions());
  const checkout = useMutation(orpc.billing.checkout.mutationOptions());
  const portal = useMutation(orpc.billing.portal.mutationOptions());
  const [tab, setTab] = useState<Tab | null>(null);
  // The button that opened the upgrade dialog, or null while it is closed.
  const [upgradeFrom, setUpgradeFrom] = useState<string | null>(null);
  // Billing belongs to the account owner; teammates see usage only.
  const canBill = useAccount().can("billing");
  const planId = data?.planId ?? null;
  const isMetered = isMeteredPlan(planId);
  // What this account's own subscription costs, which differs from the
  // catalog for an account still on an older plan version.
  const monthly = data?.monthlyUsd ?? planMonthly(planId);
  const credits = data?.credits ?? null;
  const planName = data?.planName ?? FREE.name;
  const cancelsAt = data?.cancelsAt ?? null;
  const renewsAt = cancelsAt ? null : (data?.renewsAt ?? null);
  const pastDue = data?.pastDue ?? false;

  // Every monthly allowance refills on the same boundary, so the first one
  // that reports a date speaks for all of them. Read off the balances rather
  // than the subscription: Free has no billing period to renew, but its
  // allowances still reset. Storage returns null (it's cumulative), which is
  // why this picks the first non-null instead of a fixed feature.
  const periodEnd =
    FEATURES.map((feature) => data?.features[feature.id]?.resetsAt).find(
      (value): value is number => typeof value === "number",
    ) ??
    data?.renewsAt ??
    null;
  const periodStart = periodEnd ? monthBefore(periodEnd) : null;
  const now = Date.now();
  const totalDays =
    periodEnd && periodStart ? Math.round((periodEnd - periodStart) / DAY) : 0;
  const elapsedDays =
    periodStart !== null ? Math.max(0, (now - periodStart) / DAY) : 0;
  const canProject = totalDays > 0 && elapsedDays >= MIN_DAYS_TO_PROJECT;
  /** Where an amount used so far lands at the end of the period at this pace. */
  const pace = (used: number) =>
    canProject ? (used / elapsedDays) * totalDays : used;
  /** When an amount used so far reaches `target` at this pace. */
  const reachesAt = (used: number, target: number) =>
    (periodStart ?? now) + (target / (used || 1)) * elapsedDays * DAY;

  const spent = data ? monthly + overageUsd(data) : monthly;
  // On a credit plan the whole credit balance is projected at its own pace;
  // on an older per-feature plan, each feature past its grant.
  const projectedUsage = credits ? pace(credits.usedUsd) : 0;
  const projectedSpend = credits
    ? monthly + Math.max(0, projectedUsage - credits.grantedUsd)
    : monthly +
      FEATURES.reduce((total, feature) => {
        const usage = data?.features[feature.id];
        if (!usage) return total;
        const used = usage.resetsAt !== null ? pace(usage.used) : usage.used;
        return total + overUnits({ ...usage, used }) * feature.rate;
      }, 0);

  const rows = FEATURES.map((feature) => {
    const usage = data?.features[feature.id];
    const used = usage?.used ?? 0;
    const granted = usage?.granted ?? 0;
    const resets = usage?.resetsAt != null;
    const capped = !!usage && !usage.unlimited && granted > 0;
    const projected = resets ? pace(used) : used;
    const ratio = capped ? used / granted : 0;
    const tone: Tone = isMetered
      ? "neutral"
      : ratio >= 1
        ? "danger"
        : ratio >= 0.8 || (capped && resets && projected > granted)
          ? "warning"
          : "neutral";
    // On Free, when this allowance runs out at the current pace.
    const pausesAt =
      !isMetered && capped && resets && ratio < 1 && projected > granted
        ? reachesAt(used, granted)
        : null;
    return {
      feature,
      usage,
      used,
      granted,
      resets,
      capped,
      projected,
      ratio,
      tone,
      pausesAt,
      cost: costOf(feature, used),
    };
  });

  // Free accounts from before Pay as you go hold larger allowances until
  // EARLY_ALLOWANCES_END; once Autumn moves them, this turns false by itself.
  const early =
    !isMetered &&
    rows.some((row) => row.capped && row.granted > row.feature.grant);
  const exhausted = rows.filter((row) => row.capped && row.ratio >= 1);
  const runningOut = rows
    .filter((row) => row.pausesAt !== null)
    .sort((a, b) => (a.pausesAt ?? 0) - (b.pausesAt ?? 0))[0];
  // What a Free account would pay on Pay as you go at its current pace.
  const paceUsd = rows.reduce(
    (total, row) => total + costOf(row.feature, row.projected),
    0,
  );
  const paygEstimate = Math.max(PAID.monthlyUsd, paceUsd);

  const history = useQuery(
    orpc.usage.history.queryOptions({
      input: { start: periodStart ?? 0 },
      enabled: periodStart !== null,
    }),
  );
  const paymentMethod = useQuery({
    ...orpc.billing.paymentMethod.queryOptions(),
    enabled: isMetered && canBill,
  });

  // The tab a visit opens on: what the period costs on a metered plan, and
  // the allowance closest to running out on Free.
  const tightest = rows
    .filter((row) => row.capped && row.resets)
    .sort((a, b) => b.ratio - a.ratio)[0];
  const active: Tab =
    tab ?? (isMetered ? "spend" : (tightest?.feature.id ?? FEATURES[1].id));
  const tabs: Tab[] = isMetered
    ? ["spend", ...FEATURES.map((feature) => feature.id)]
    : FEATURES.map((feature) => feature.id);
  const activeRow = rows.find((row) => row.feature.id === active);

  /** A curve over the period from the daily bins, ending on the live figure. */
  const curve = (
    valueAt: (used: Partial<Record<string, number>>) => number,
    live: number,
  ): Point[] | null => {
    if (periodStart === null || !history.data) return null;
    const used: Record<string, number> = {};
    const points = [{ t: periodStart, v: valueAt(used) }];
    for (const bin of [...history.data].sort((a, b) => a.day - b.day)) {
      for (const [id, value] of Object.entries(bin.values)) {
        used[id] = (used[id] ?? 0) + (value ?? 0);
      }
      // Today's bin is still filling: the live figure below stands for it.
      if (bin.day + DAY <= now) {
        points.push({ t: bin.day + DAY, v: valueAt(used) });
      }
    }
    // End on the live figure: the balances already count traffic that
    // Autumn's event store has yet to aggregate.
    points.push({ t: now, v: live });
    return points;
  };

  const end = periodEnd ?? now;

  /** The chart of one allowance over the period: the feature tabs and the upgrade dialog. */
  const featureChart = (
    row: (typeof rows)[number],
  ): React.ComponentProps<typeof PeriodChart> | null => {
    const { feature, used, granted, resets, capped, projected, tone } = row;
    const fmt = feature.format;
    // Storage is held, not used up over the month: no daily curve, no pace.
    const points = resets
      ? curve((u) => u[feature.id] ?? 0, used)
      : periodStart !== null
        ? [
            { t: periodStart, v: used },
            { t: now, v: used },
          ]
        : null;
    if (!points || periodStart === null) return null;
    const lines: ChartLine[] = [];
    if (capped) {
      lines.push({
        v: granted,
        label: `${fmt(granted)} allowance`,
        tone: tone === "neutral" ? "neutral" : tone,
      });
    }
    if (early && feature.grant !== granted) {
      lines.push({
        v: feature.grant,
        label: `${fmt(feature.grant)} from ${shortDate(EARLY_ALLOWANCES_END)}`,
        tone: "neutral",
        future: true,
      });
    }
    const paused = !isMetered && capped && row.ratio >= 1;
    const pausedPoint = paused
      ? (points.find((p) => p.v >= granted) ?? points[points.length - 1])
      : null;
    return {
      points,
      start: periodStart,
      end,
      projection:
        !resets || !canProject || paused
          ? null
          : row.pausesAt !== null
            ? { t: row.pausesAt, v: granted }
            : { t: end, v: projected },
      hold: paused
        ? { t: now, v: granted, tone: "danger" }
        : row.pausesAt !== null
          ? { t: row.pausesAt, v: granted, tone: "warning" }
          : null,
      lines,
      marker: pausedPoint
        ? {
            ...pausedPoint,
            label: `Paused since ${shortDate(pausedPoint.t)}`,
            tone: "danger",
          }
        : row.pausesAt !== null
          ? {
              t: row.pausesAt,
              v: granted,
              label: `Pauses around ${shortDate(row.pausesAt)}`,
              tone: "warning",
            }
          : null,
      format: fmt,
    };
  };

  // Everything the stats row and the chart show for the open tab.
  let stats: { label: string; value: string; tone?: Tone }[] = [];
  let chart: React.ComponentProps<typeof PeriodChart> | null = null;

  if (active === "spend") {
    if (credits) {
      const over = credits.usedUsd > credits.grantedUsd;
      stats = [
        { label: "Usage so far", value: formatUsd(credits.usedUsd) },
        over
          ? {
              label: `Past the $${credits.grantedUsd}`,
              value: formatUsd(credits.usedUsd - credits.grantedUsd),
            }
          : { label: "Included", value: formatUsd(credits.grantedUsd) },
        {
          label: "Projected bill",
          value: canProject ? formatUsd(projectedSpend) : "-",
        },
        { label: "Billed on", value: renewsAt ? shortDate(renewsAt) : "-" },
      ];
      const points = curve(usageUsd, credits.usedUsd);
      if (points && periodStart !== null) {
        const crossed = points.find((p) => p.v >= credits.grantedUsd);
        const crossesAt =
          !over && canProject && projectedUsage > credits.grantedUsd
            ? reachesAt(credits.usedUsd, credits.grantedUsd)
            : null;
        chart = {
          points,
          start: periodStart,
          end,
          projection: canProject ? { t: end, v: projectedUsage } : null,
          hold: null,
          lines: [
            {
              v: credits.grantedUsd,
              label: `${formatUsd(credits.grantedUsd)} included`,
              tone: "neutral",
            },
          ],
          marker: crossed
            ? {
                t: crossed.t,
                v: credits.grantedUsd,
                label: `Past $${credits.grantedUsd} on ${shortDate(crossed.t)}`,
                tone: "neutral",
              }
            : crossesAt
              ? {
                  t: crossesAt,
                  v: credits.grantedUsd,
                  label: `Past $${credits.grantedUsd} around ${shortDate(crossesAt)}`,
                  tone: "neutral",
                }
              : null,
          format: formatUsd,
        };
      }
    } else {
      // An older plan version: a base price, then each feature past its grant.
      stats = [
        { label: "Spend so far", value: formatUsd(spent) },
        { label: "Base price", value: formatUsd(monthly) },
        {
          label: "Projected bill",
          value: canProject ? formatUsd(projectedSpend) : "-",
        },
        { label: "Billed on", value: renewsAt ? shortDate(renewsAt) : "-" },
      ];
      const points = curve(
        (used) =>
          monthly +
          FEATURES.reduce((total, feature) => {
            const usage = data?.features[feature.id];
            if (!usage) return total;
            // Storage has no daily history here: held at today's figure.
            const amount =
              feature.id === "storage_mb"
                ? usage.used
                : (used[feature.id] ?? 0);
            return total + overUnits({ ...usage, used: amount }) * feature.rate;
          }, 0),
        spent,
      );
      if (points && periodStart !== null) {
        chart = {
          points,
          start: periodStart,
          end,
          projection: canProject ? { t: end, v: projectedSpend } : null,
          hold: null,
          lines: [],
          marker: null,
          format: formatUsd,
        };
      }
    }
  } else if (activeRow) {
    const { feature, used, granted, resets, capped, projected, tone } =
      activeRow;
    const fmt = feature.format;
    if (isMetered) {
      stats = [
        { label: "Used", value: fmt(used) },
        {
          label: resets ? "Cost so far" : "Cost a month",
          value: formatUsd(activeRow.cost),
        },
        {
          label: "Projected",
          value: resets && canProject ? fmt(projected) : "-",
        },
        { label: "Price", value: feature.price.replace(" / month", "") },
      ];
    } else {
      const pausedAt =
        activeRow.ratio >= 1
          ? (curve((u) => u[feature.id] ?? 0, used)?.find((p) => p.v >= granted)
              ?.t ?? now)
          : null;
      stats = [
        { label: "Used", value: fmt(used) },
        { label: "Allowance", value: capped ? fmt(granted) : "-" },
        pausedAt !== null
          ? { label: "Paused since", value: shortDate(pausedAt), tone }
          : activeRow.pausesAt !== null
            ? {
                label: "At this pace",
                value: `Pauses ${shortDate(activeRow.pausesAt)}`,
                tone,
              }
            : resets
              ? {
                  label: "Projected",
                  value: canProject ? fmt(projected) : "-",
                }
              : { label: "Left", value: fmt(Math.max(0, granted - used)) },
        early
          ? {
              label: `From ${shortDate(EARLY_ALLOWANCES_END)}`,
              value: fmt(feature.grant),
            }
          : {
              label: "Resets",
              value: resets && periodEnd ? shortDate(periodEnd) : "Never",
            },
      ];
    }

    chart = featureChart(activeRow);
  }

  const card = paymentMethod.data;
  const cardText = card
    ? card.last4
      ? `${capitalize(card.brand ?? "card")} ending ${card.last4}`
      : `${capitalize(card.type)} on file`
    : null;
  const noCard = isMetered && canBill && paymentMethod.isSuccess && !card;

  const handleUpgrade = async () => {
    const { paymentUrl } = await checkout.mutateAsync({});
    // Always set, since checkout asks Autumn for a Stripe page unconditionally.
    // If Autumn ever attaches without one, refetch rather than sit on stale UI.
    if (paymentUrl) window.location.href = paymentUrl;
    else queryClient.invalidateQueries({ queryKey: orpc.usage.get.key() });
  };

  const handlePortal = async () => {
    const { url } = await portal.mutateAsync({});
    window.location.href = url;
  };

  // The allowance the upgrade dialog charts: paused, then about to pause,
  // then the closest to its limit.
  const focusRow =
    exhausted[0] ??
    runningOut ??
    rows.find((row) => row.feature.id === tightest?.feature.id);
  const paywall = {
    source: upgradeFrom ?? "",
    focus: focusRow?.feature.id ?? null,
    variant: "b" as const,
  };

  // Buttons elsewhere (the sidebar card, Buckets, Team) land here with
  // ?upgrade=<source>: open the dialog once the plan is known, and drop the
  // param so a reload doesn't reopen it.
  useEffect(() => {
    const from = new URLSearchParams(window.location.search).get("upgrade");
    if (!from || !data) return;
    window.history.replaceState(null, "", window.location.pathname);
    if (!isMeteredPlan(data.planId) && canBill) setUpgradeFrom(from);
  }, [data, canBill]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: once per opening, with the focus and source of that moment.
  useEffect(() => {
    if (upgradeFrom) trackPaywallViewed(paywall);
  }, [upgradeFrom]);

  if (isError) {
    return <p className="text-destructive text-sm">Failed to load usage.</p>;
  }

  const upgradeButton = (label: string = UPGRADE_PLAN.cta) =>
    canBill && (
      <Button
        size="sm"
        disabled={isLoading}
        onClick={() => setUpgradeFrom("banner")}
      >
        {label}
      </Button>
    );
  const portalButton = (label: string, variant?: "outline") =>
    canBill && (
      <Button
        size="sm"
        variant={variant}
        disabled={portal.isPending}
        onClick={handlePortal}
      >
        {portal.isPending ? "Opening..." : label}
      </Button>
    );

  // One banner at most, the most pressing first.
  const resetDate = periodEnd ? shortDate(periodEnd) : "the reset";
  const pausedLabels = exhausted.map((row) => row.feature.label);
  const pausedTitle =
    pausedLabels.length > 1
      ? `${pausedLabels.slice(0, -1).join(", ")} and ${inSentence(pausedLabels[pausedLabels.length - 1])} are paused`
      : `${pausedLabels[0]} is paused`;
  const earlyMisfit = rows
    .filter((row) => row.capped && row.projected > row.feature.grant)
    .sort(
      (a, b) => b.projected / b.feature.grant - a.projected / a.feature.grant,
    )[0];
  const banner = pastDue ? (
    <Banner
      tone="danger"
      title="The last payment failed"
      action={portalButton("Update card")}
    >
      The card was declined. Update it to keep {PAID.name.toLowerCase()}{" "}
      running; Stripe tries the payment again in the meantime.
    </Banner>
  ) : exhausted.length > 0 ? (
    <Banner tone="danger" title={pausedTitle} action={upgradeButton()}>
      {exhausted.length > 1 ? "They resume" : "It resumes"} on {resetDate}, or
      right away with {PAID.name.toLowerCase()}.
    </Banner>
  ) : runningOut?.pausesAt ? (
    <Banner
      tone="warning"
      title={`${runningOut.feature.label} pause around ${shortDate(runningOut.pausesAt)}`}
      action={upgradeButton()}
    >
      At this pace the {runningOut.feature.format(runningOut.granted)} allowance
      runs out before {resetDate}. {PAID.name} keeps it running.
    </Banner>
  ) : noCard ? (
    <Banner
      tone="warning"
      title={`Add a card before ${renewsAt ? shortDate(renewsAt) : "the renewal"}`}
      action={portalButton("Add a card")}
    >
      Your next invoice, {formatUsd(canProject ? projectedSpend : monthly)} at
      this pace, is due then.
    </Banner>
  ) : cancelsAt ? (
    <Banner
      tone="neutral"
      title={`${planName} ends on ${shortDate(cancelsAt)}`}
      action={portalButton(`Keep ${PAID.name.toLowerCase()}`, "outline")}
    >
      Then this account moves to Free and its allowances, with {FREE.buckets}{" "}
      bucket and {FREE.seats} team member. Usage until then is billed on{" "}
      {shortDate(cancelsAt)}.
    </Banner>
  ) : early ? (
    <Banner
      tone="info"
      title={`You keep your early allowances until ${shortDate(EARLY_ALLOWANCES_END)}, ${new Date(EARLY_ALLOWANCES_END).getUTCFullYear()}`}
      action={earlyMisfit ? upgradeButton() : undefined}
    >
      {earlyMisfit
        ? `From then, Free includes ${amountOf(earlyMisfit.feature, earlyMisfit.feature.grant)} a month and you use about ${earlyMisfit.feature.format(earlyMisfit.projected)}. ${PAID.name} would cost ${formatUsd(paygEstimate)} a month at this usage.`
        : `Then Free moves to ${FEATURES.map((feature) =>
            amountOf(feature, feature.grant),
          )
            .join(", ")
            .replace(/, ([^,]*)$/, " and $1")} a month. Your usage today fits.`}
    </Banner>
  ) : null;

  // The whole tab is one skeleton: the chart, the plan's renewal and card all
  // depend on what loads, so drawing it piecemeal let each of them pop in and
  // push the rest down. Under this id skullet recalls the tab as it last looked.
  const loading =
    isLoading ||
    (periodStart !== null && history.isPending) ||
    (isMetered && canBill && paymentMethod.isPending);

  const maxCost = Math.max(...rows.map((row) => row.cost), 0.0001);
  const listRows = isMetered ? [...rows].sort((a, b) => b.cost - a.cost) : rows;
  const tabLabel = (id: Tab) =>
    id === "spend"
      ? "Spend"
      : (FEATURES.find((feature) => feature.id === id)?.label ?? id).replace(
          "Image transformations",
          "Transformations",
        );

  const planBadge = cancelsAt
    ? "Ending"
    : credits
      ? `$${monthly} minimum`
      : isMetered
        ? `$${monthly} + usage`
        : early
          ? "Early allowances"
          : "$0";
  const planLine = isMetered
    ? [
        cancelsAt
          ? `Ends ${shortDate(cancelsAt)}`
          : renewsAt
            ? `Renews ${shortDate(renewsAt)}`
            : null,
        cardText,
      ]
        .filter(Boolean)
        .join(" · ")
    : early
      ? `Never billed. Yours until ${shortDate(EARLY_ALLOWANCES_END)}, ${new Date(EARLY_ALLOWANCES_END).getUTCFullYear()}, then the new Free allowances apply.`
      : `Never billed. Each allowance pauses when it runs out, until ${resetDate}.`;

  const content = (
    <div className="flex flex-col gap-5">
      {banner}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
          {/* The same sliding tabs as the asset preview. */}
          <Tabs value={active} onValueChange={(value) => setTab(value as Tab)}>
            <TabsList aria-label="Metric">
              {tabs.map((id) => {
                const row = rows.find((r) => r.feature.id === id);
                return (
                  <TabsTab key={id} value={id}>
                    {tabLabel(id)}
                    {row && row.tone !== "neutral" && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-1.5 rounded-full",
                          row.tone === "danger" ? "bg-ds-red" : "bg-ds-amber",
                        )}
                      />
                    )}
                  </TabsTab>
                );
              })}
            </TabsList>
          </Tabs>
        </div>
        {periodStart && periodEnd && (
          <p className="text-[13px] text-muted-foreground">
            {shortDate(periodStart)} to {shortDate(periodEnd)}
            {" · "}day {Math.min(totalDays, Math.floor(elapsedDays) + 1)} of{" "}
            {totalDays}
          </p>
        )}
      </div>

      <section className="ds-tile">
        <dl className="grid @3xl:grid-cols-4 grid-cols-2">
          {stats.map((stat) => (
            <Stat key={stat.label} {...stat} />
          ))}
        </dl>
        <div className="ds-tile-divider" />
        <div className="px-5 pt-6 pb-4">
          {chart ? (
            <PeriodChart {...chart} />
          ) : (
            <p className="py-10 text-center text-muted-foreground text-sm">
              The chart appears once this period has a day of usage.
            </p>
          )}
        </div>
      </section>

      <div className="grid @3xl:grid-cols-2 items-start gap-5">
        <section className="ds-tile p-5">
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <h2 className="font-medium">
              {isMetered ? "By feature" : "Allowances"}
            </h2>
            <span className="text-muted-foreground">
              {isMetered
                ? "So far"
                : early
                  ? `Used · from ${shortDate(EARLY_ALLOWANCES_END)}`
                  : "Used this month"}
            </span>
          </div>
          <ul className="mt-3 flex flex-col gap-1">
            {listRows.map((row) => {
              const { feature, used, granted, ratio, tone, capped } = row;
              const pct = isMetered
                ? (row.cost / maxCost) * 100
                : Math.min(100, ratio * 100);
              return (
                <li key={feature.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTab(feature.id)}
                    className="relative flex h-9 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-[8px] px-2.5 text-left text-[13.5px] outline-none transition-colors hover:bg-ds-row-hover focus-visible:outline-2 focus-visible:outline-ds-ring"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-y-0 left-0 rounded-[8px]",
                        TONE_ROW[tone],
                      )}
                      style={{ width: `${pct}%` }}
                    />
                    <span className="relative min-w-0 truncate">
                      {feature.label}{" "}
                      <span className="text-muted-foreground tabular-nums">
                        {capped && !isMetered
                          ? `${feature.format(used)} of ${feature.format(granted)}`
                          : feature.format(used)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "relative shrink-0 font-medium tabular-nums",
                        TONE_TEXT[tone],
                        early && tone === "neutral" && "text-ds-secondary",
                      )}
                    >
                      {isMetered
                        ? formatUsd(row.cost)
                        : ratio >= 1
                          ? "Paused"
                          : early
                            ? feature.format(feature.grant)
                            : `${Math.round(ratio * 100)}%`}
                    </span>
                  </button>
                  {HINTS[feature.id] ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`About ${feature.label}`}
                          className="flex size-7 shrink-0 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <Info className="size-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-56">
                        {HINTS[feature.id]}
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    <span className="size-7 shrink-0" />
                  )}
                </li>
              );
            })}
          </ul>
          {credits && (
            <div className="ds-tile-row mt-3 flex justify-between gap-3 pt-3 text-[13.5px] tabular-nums">
              {credits.usedUsd > credits.grantedUsd ? (
                <>
                  <span className="text-muted-foreground">
                    {formatUsd(monthly)} minimum +{" "}
                    {formatUsd(credits.usedUsd - credits.grantedUsd)} of extra
                    usage
                  </span>
                  <span>{formatUsd(spent)} so far</span>
                </>
              ) : (
                <>
                  <span className="text-muted-foreground">
                    Included in the {formatUsd(monthly)} minimum
                  </span>
                  <span>
                    {formatUsd(credits.usedUsd)} of{" "}
                    {formatUsd(credits.grantedUsd)}
                  </span>
                </>
              )}
            </div>
          )}
        </section>

        <section className="ds-tile flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-medium text-sm">{planName}</h2>
                <span className="ds-pill">{planBadge}</span>
              </div>
              {planLine && (
                <p className="text-[13.5px] text-muted-foreground">
                  {planLine}
                </p>
              )}
            </div>
            {isMetered && (
              <div className="shrink-0">
                {canBill && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={portal.isPending}
                    onClick={handlePortal}
                  >
                    {portal.isPending ? "Opening..." : "Manage subscription"}
                    <ExternalLink />
                  </Button>
                )}
              </div>
            )}
          </div>

          {pastDue && canBill ? (
            <p className="flex items-center justify-between gap-3 rounded-[10px] bg-ds-red/10 px-3 py-2.5 text-[13.5px] text-ds-red">
              <span>Payment failed{cardText ? ` · ${cardText}` : ""}</span>
            </p>
          ) : noCard ? (
            <p className="flex items-center justify-between gap-3 rounded-[10px] bg-ds-amber/10 px-3 py-2.5 text-[13.5px] text-ds-amber">
              No card on file
            </p>
          ) : !canBill ? (
            <p className="rounded-[10px] bg-ds-subtle px-3 py-2.5 text-[13.5px] text-ds-secondary">
              Billing is managed by the account owner.
            </p>
          ) : null}

          {!isMetered && canBill && (
            <div className="flex flex-col gap-2 rounded-[10px] bg-ds-subtle p-3.5">
              <p className="font-medium text-sm">{PAID.name}</p>
              <p className="text-[13.5px] text-ds-secondary">
                ${PAID.monthlyUsd} minimum usage, which includes $
                {PAID.creditUsd} of usage every month. Nothing pauses,{" "}
                {PAID.buckets} buckets and {PAID.seats} team members.
              </p>
              <p className="text-[13px] text-muted-foreground tabular-nums">
                At your current usage: {formatUsd(paygEstimate)} a month
              </p>
              <Button
                className="mt-1 w-full"
                disabled={isLoading}
                onClick={() => setUpgradeFrom("plan_card")}
              >
                {UPGRADE_PLAN.cta}
              </Button>
            </div>
          )}

          {isMetered && (
            <dl className="text-[13.5px]">
              {FEATURES.map((feature) => (
                <div
                  key={feature.id}
                  className="ds-tile-row flex justify-between gap-3 py-2"
                >
                  <dt className="text-muted-foreground">{feature.label}</dt>
                  <dd className="tabular-nums">{perUnit(feature)}</dd>
                </div>
              ))}
              <div className="ds-tile-row flex justify-between gap-3 py-2">
                <dt className="text-muted-foreground">Buckets, team members</dt>
                <dd className="tabular-nums">
                  {PAID.buckets}, {PAID.seats}
                </dd>
              </div>
            </dl>
          )}

          <details className="group text-[13px]">
            <summary className="w-fit cursor-pointer list-none text-muted-foreground transition-colors hover:text-foreground">
              {isMetered ? "Compare with Free" : "See unit prices"}
            </summary>
            <table className="mt-3 w-full text-[13px] tabular-nums">
              <thead>
                <tr className="text-muted-foreground">
                  <th className="pb-2 text-left font-normal" />
                  <th className="pb-2 text-right font-normal">Free</th>
                  <th className="pb-2 text-right font-normal">{PAID.name}</th>
                </tr>
              </thead>
              <tbody>
                {FEATURES.map((feature) => (
                  <tr key={feature.id} className="ds-tile-row">
                    <td className="py-2">{feature.label}</td>
                    <td className="py-2 text-right text-muted-foreground">
                      {feature.free.replace(" / mo", "")}
                    </td>
                    <td className="py-2 text-right">{feature.price}</td>
                  </tr>
                ))}
                <tr className="ds-tile-row">
                  <td className="py-2">Buckets, team members</td>
                  <td className="py-2 text-right text-muted-foreground">
                    {FREE.buckets}, {FREE.seats}
                  </td>
                  <td className="py-2 text-right">
                    {PAID.buckets}, {PAID.seats}
                  </td>
                </tr>
                <tr className="ds-tile-row font-medium">
                  <td className="pt-2">Price</td>
                  <td className="pt-2 text-right text-muted-foreground">$0</td>
                  <td className="pt-2 text-right">
                    ${PAID.monthlyUsd} minimum
                  </td>
                </tr>
              </tbody>
            </table>
          </details>

          {portal.isError && (
            <p className="text-destructive text-xs">
              Couldn't open the billing portal. Try again.
            </p>
          )}
        </section>
      </div>
    </div>
  );

  // An allowance nobody has touched yet is an empty chart: no hero then.
  const upgradeChart =
    focusRow && focusRow.used > 0 ? featureChart(focusRow) : null;
  const pausedNames = exhausted.map((row) => inSentence(row.feature.label));
  const upgradeTitle =
    pausedNames.length > 0
      ? `Resume ${pausedNames.join(" and ")} now`
      : runningOut
        ? `Keep ${inSentence(runningOut.feature.label)} running`
        : "Never hit a Free limit again";
  const upgradeNote = canProject
    ? paceUsd <= PAID.creditUsd
      ? `About ${formatUsd(paceUsd)} of usage by ${resetDate}, covered by the $${PAID.creditUsd}.`
      : `About ${formatUsd(paceUsd)} of usage by ${resetDate}: $${PAID.creditUsd} included, the rest on the next invoice.`
    : null;

  return (
    <>
      <Skeleton id="billing" loading={loading} label="Loading usage">
        {content}
      </Skeleton>
      <UpgradeDialog
        open={upgradeFrom !== null}
        onOpenChange={(open) => {
          if (open) return;
          trackPaywallClosed(paywall);
          setUpgradeFrom(null);
        }}
        title={upgradeTitle}
        hero={upgradeChart && <PeriodChart {...upgradeChart} />}
        note={upgradeNote}
        pending={checkout.isPending}
        onContinue={() => {
          trackPurchaseStarted(paywall);
          void handleUpgrade();
        }}
      />
    </>
  );
}
