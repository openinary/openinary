"use client";

import {
  type BillCallout,
  type BillFeature,
  BillingScreen,
  type BillSpend,
  UpgradeDone,
  usd,
} from "@openinary/dashboard";
import { PLANS, UPGRADE_PLAN } from "@openinary/plans";
import { SITE_URL } from "@openinary/site";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useUpgrade } from "@/components/settings/upgrade";
import { useAccount } from "@/hooks/use-account";
import { FEATURES, isMeteredPlan, LIMIT_EFFECT, overageUsd, overUnits, planMonthly } from "@/lib/usage";
import { orpc } from "@/utils/orpc";

type FeatureId = (typeof FEATURES)[number]["id"];

const PAID = PLANS[UPGRADE_PLAN.id];
const FREE = PLANS.free;

// Accounts created before the Pay as you go release keep their larger Free
// allowances until this date, then move to the catalog's (2026-11-28, #252).
const EARLY_ALLOWANCES_END = Date.UTC(2027, 0, 5);

const DAY = 86_400_000;
// A day or two of traffic says little about a month: below this, projecting
// would turn one busy afternoon into an alarming number.
const MIN_DAYS_TO_PROJECT = 2;

const TABS: Record<FeatureId, string> = {
  storage_mb: "Storage",
  image_transformations: "Transformations",
  video_processing_seconds: "Video",
  cdn_requests: "CDN",
};

/**
 * The same moment one month earlier, clamped to the end of a shorter month the
 * way billing anchors are: a period ending Oct 31 began Sep 30.
 */
function monthBefore(ms: number) {
  const date = new Date(ms);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() - 1);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return date.getTime();
}

// Autumn timestamps are epoch milliseconds.
const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const inSentence = (label: string) => label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " ");

/** Settings > Billing on Cloud: Autumn's balances and daily usage, the PAYG rules, Stripe. */
export function BillingTab() {
  const { data, isLoading, isError, refetch } = useQuery(orpc.usage.get.queryOptions());
  const portal = useMutation(orpc.billing.portal.mutationOptions());
  // Billing belongs to the account owner; teammates see usage only.
  const canBill = useAccount().can("billing");
  const upgrade = useUpgrade("billing");

  const planId = data?.planId ?? null;
  const isMetered = isMeteredPlan(planId);
  // What this account's own subscription costs, which differs from the
  // catalog for an account still on an older plan version.
  const monthly = data?.monthlyUsd ?? planMonthly(planId);
  const credits = data?.credits ?? null;
  const cancelsAt = data?.cancelsAt ?? null;
  const renewsAt = cancelsAt ? null : (data?.renewsAt ?? null);
  const pastDue = data?.pastDue ?? false;

  // Every monthly allowance refills on the same boundary: the first one that
  // reports a date speaks for all of them (storage is cumulative: null).
  const periodEnd =
    FEATURES.map((f) => data?.features[f.id]?.resetsAt).find((v): v is number => typeof v === "number") ??
    data?.renewsAt ??
    null;
  const periodStart = periodEnd ? monthBefore(periodEnd) : null;
  const now = Date.now();
  const totalDays = periodEnd && periodStart ? Math.round((periodEnd - periodStart) / DAY) : 0;
  const elapsedDays = periodStart !== null ? Math.max(0, (now - periodStart) / DAY) : 0;
  const canProject = totalDays > 0 && elapsedDays >= MIN_DAYS_TO_PROJECT;
  const pace = (used: number) => (canProject ? (used / elapsedDays) * totalDays : used);
  const reachesAt = (used: number, target: number) => (periodStart ?? now) + (target / (used || 1)) * elapsedDays * DAY;

  const history = useQuery(
    orpc.usage.history.queryOptions({ input: { start: periodStart ?? 0 }, enabled: periodStart !== null }),
  );
  const paymentMethod = useQuery({ ...orpc.billing.paymentMethod.queryOptions(), enabled: isMetered && canBill });

  // Day by day over the period so far: Autumn's bins, keyed by day index.
  const today = Math.min(Math.max(0, totalDays - 1), Math.floor(elapsedDays));
  const bins: Partial<Record<string, number>>[] = Array.from({ length: today + 1 }, () => ({}));
  if (periodStart !== null)
    for (const bin of history.data ?? []) {
      const i = Math.floor((bin.day - periodStart) / DAY);
      if (i >= 0 && i <= today) for (const [k, v] of Object.entries(bin.values)) bins[i][k] = (bins[i][k] ?? 0) + (v ?? 0);
    }
  // Storage has no daily history: its tab shows today's figure (no bars); the spend estimate holds it at today's figure.
  const storageNow = data?.features.storage_mb?.used ?? 0;
  const dailyOf = (id: FeatureId) => bins.map((b) => (id === "storage_mb" ? storageNow : (b[id] ?? 0)));
  /** The day a cumulative series reaches `target`, or null. */
  const crossing = (daily: number[], target: number) => {
    let sum = 0;
    for (let i = 0; i < daily.length; i++) {
      sum += daily[i];
      if (sum >= target && periodStart !== null) return periodStart + i * DAY;
    }
    return null;
  };

  const rows = FEATURES.map((feature) => {
    const usage = data?.features[feature.id];
    const used = usage?.used ?? 0;
    const granted = usage?.granted ?? 0;
    const resets = usage?.resetsAt != null;
    const capped = !!usage && !usage.unlimited && granted > 0;
    const projected = resets ? pace(used) : used;
    const ratio = capped ? used / granted : 0;
    const pausesAt = !isMetered && capped && resets && ratio < 1 && projected > granted ? reachesAt(used, granted) : null;
    return { feature, used, granted, resets, capped, projected, ratio, pausesAt, cost: used * feature.rate };
  });
  const early = !isMetered && rows.some((r) => r.capped && r.granted > r.feature.grant);
  const exhausted = rows.filter((r) => !isMetered && r.capped && r.ratio >= 1);
  const runningOut = rows.filter((r) => r.pausesAt !== null).sort((a, b) => (a.pausesAt ?? 0) - (b.pausesAt ?? 0))[0];
  const paceUsd = rows.reduce((t, r) => t + r.projected * r.feature.rate, 0);
  const paygEstimate = Math.max(PAID.monthlyUsd, paceUsd);

  const features: BillFeature[] = rows.map((r) => {
    const daily = r.feature.id === "storage_mb" ? [] : dailyOf(r.feature.id);
    const paused = !isMetered && r.capped && r.ratio >= 1;
    const since = paused && r.resets ? crossing(daily, r.granted) : null;
    return {
      id: r.feature.id,
      label: r.feature.label,
      tab: TABS[r.feature.id] ?? r.feature.short,
      used: r.used,
      granted: !isMetered && r.capped ? r.granted : null,
      format: r.feature.format,
      cost: r.cost,
      price: r.feature.price,
      resets: r.resets,
      daily,
      paused,
      pausedSince: since ? shortDate(since) : null,
      pausesAround: r.pausesAt ? shortDate(r.pausesAt) : null,
    };
  });

  const spentSoFar = data ? monthly + overageUsd(data) : monthly;
  const projectedUsage = credits ? pace(credits.usedUsd) : 0;
  const projectedSpend = credits
    ? monthly + Math.max(0, projectedUsage - credits.grantedUsd)
    : monthly +
      rows.reduce((t, r) => {
        const usage = data?.features[r.feature.id];
        return usage ? t + overUnits({ ...usage, used: r.projected }) * r.feature.rate : t;
      }, 0);
  const dollars = Object.fromEntries(
    FEATURES.map((f) => [f.id, dailyOf(f.id).map((v) => (f.id === "storage_mb" ? (v * f.rate) / (totalDays || 30) : v * f.rate))]),
  );
  const spendDaily = bins.map((_, i) => FEATURES.reduce((t, f) => t + dollars[f.id][i], 0));
  const spend: BillSpend | null = isMetered
    ? {
        used: credits ? credits.usedUsd : spentSoFar,
        included: credits?.grantedUsd ?? 0,
        minimum: monthly,
        projected: canProject ? (credits ? projectedUsage : projectedSpend) : null,
        bill: canProject ? projectedSpend : null,
        includedUsedOn: credits && credits.usedUsd >= credits.grantedUsd ? ((d) => (d ? shortDate(d) : null))(crossing(spendDaily, credits.grantedUsd)) : null,
        daily: dollars,
      }
    : null;

  const card = paymentMethod.data;
  const cardText = card ? (card.last4 ? `${capitalize(card.brand ?? "card")} •••• ${card.last4}` : `${capitalize(card.type)} on file`) : null;
  const noCard = isMetered && canBill && paymentMethod.isSuccess && !card;

  const openPortal = async () => {
    try {
      const { url } = await portal.mutateAsync({});
      window.location.href = url;
    } catch {
      toast.error("Couldn't open the billing portal. Try again.");
    }
  };

  // The allowance the upgrade dialog charts: paused, then about to pause, then the closest to its limit.
  const tightest = rows.filter((r) => r.capped && r.resets).sort((a, b) => b.ratio - a.ratio)[0];
  const focus = exhausted[0] ?? runningOut ?? tightest;
  const openUpgrade = (from: string) => upgrade.openFor(focus?.feature.id ?? null, from);

  // Buttons elsewhere (the sidebar card, Buckets, Team) land here with
  // ?upgrade=<source>: open the dialog once the plan is known, and drop the
  // param so a reload doesn't reopen it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the plan is known.
  useEffect(() => {
    const from = new URLSearchParams(window.location.search).get("upgrade");
    if (!from || !data) return;
    window.history.replaceState(null, "", window.location.pathname);
    if (!isMeteredPlan(data.planId) && canBill) openUpgrade(from);
  }, [data, canBill]);

  // Back from Stripe (?upgraded=1): say it worked. Autumn's webhook can land a
  // moment after the redirect, so the plan is read again until it is metered.
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("upgraded")) return;
    window.history.replaceState(null, "", window.location.pathname);
    setDone(true);
  }, []);
  useEffect(() => {
    if (!done || isMetered || !data) return;
    const t = setTimeout(() => void refetch(), 2000);
    return () => clearTimeout(t);
  }, [done, isMetered, data, refetch]);

  const resetDate = periodEnd ? shortDate(periodEnd) : "the reset";
  const enable = canBill ? { label: "Enable pay as you go", onClick: () => openUpgrade("banner"), pri: true } : undefined;
  const portalAction = (label: string) => (canBill ? { label, onClick: () => void openPortal(), busy: portal.isPending } : undefined);
  const pausedLabels = exhausted.map((r) => r.feature.label);
  // One callout at most, the most pressing first.
  const callout: BillCallout | null = !data
    ? null
    : pastDue
      ? {
          tone: "danger",
          title: "The last payment failed",
          text: `The card was declined. Update it to keep ${PAID.name.toLowerCase()} running; Stripe tries the payment again in the meantime.`,
          action: portalAction("Update card"),
        }
      : exhausted.length
        ? {
            tone: "danger",
            title:
              pausedLabels.length > 1
                ? `${pausedLabels.slice(0, -1).join(", ")} and ${inSentence(pausedLabels[pausedLabels.length - 1])} stopped`
                : `${pausedLabels[0]} stopped${features.find((f) => f.id === exhausted[0].feature.id)?.pausedSince ? ` on ${features.find((f) => f.id === exhausted[0].feature.id)?.pausedSince}` : ""}`,
            text: exhausted.some((r) => r.feature.id === "cdn_requests")
              ? `Your images and videos return an error to visitors. They load again on ${resetDate}, or right away with pay as you go.`
              : `${exhausted.map((r) => LIMIT_EFFECT[r.feature.id]).join(". ")}. ${
                  exhausted.some((r) => r.resets) ? `The monthly allowance resets on ${resetDate}` : "Delete files to make room"
                }, or lift the limit right away with pay as you go.`,
            action: enable,
          }
        : runningOut?.pausesAt
          ? {
              tone: "warning",
              title: `${runningOut.feature.label} stop around ${shortDate(runningOut.pausesAt)}`,
              text: `At this pace the ${runningOut.feature.format(runningOut.granted)} allowance runs out before ${resetDate}. Pay as you go keeps it running.`,
              action: enable,
            }
          : noCard
            ? {
                tone: "warning",
                title: `Add a card before ${renewsAt ? shortDate(renewsAt) : "the renewal"}`,
                text: `Your next invoice, ${usd(canProject ? projectedSpend : monthly)} at this pace, is due then.`,
                action: portalAction("Add a card"),
              }
            : cancelsAt
              ? {
                  tone: "neutral",
                  title: `${data.planName ?? PAID.name} ends on ${shortDate(cancelsAt)}`,
                  text: `Then this account moves to Free and its allowances, with ${FREE.buckets} bucket and ${FREE.seats} team member. Usage until then is billed on ${shortDate(cancelsAt)}.`,
                  action: portalAction(`Keep ${PAID.name.toLowerCase()}`),
                }
              : early
                ? {
                    tone: "info",
                    title: `You keep your early allowances until ${shortDate(EARLY_ALLOWANCES_END)}, ${new Date(EARLY_ALLOWANCES_END).getUTCFullYear()}`,
                    text: `Then Free moves to ${FEATURES.map((f) => f.free.replace(" / mo", "")).join(", ")} a month. Pay as you go would cost ${usd(paygEstimate)} a month at this usage.`,
                  }
                : null;

  const labels =
    periodStart !== null ? Array.from({ length: totalDays }, (_, i) => shortDate(periodStart + i * DAY)) : [];
  const loading = isLoading || (periodStart !== null && history.isPending);

  // The dialog's chart: the focus allowance day by day so far.
  const focusFeature = focus && features.find((f) => f.id === focus.feature.id);
  const usage =
    focus && focusFeature && focus.used > 0 && focus.capped && periodStart !== null
      ? {
          label: focus.feature.label,
          used: Math.round(focus.used),
          limit: Math.round(focus.granted),
          bars: focusFeature.daily,
          from: shortDate(periodStart),
          to: focusFeature.pausedSince ? `Today · stopped since ${focusFeature.pausedSince}` : "Today",
        }
      : null;

  return (
    <>
      <BillingScreen
        loading={loading}
        error={isError ? "Couldn't load the usage." : null}
        onRetry={() => void refetch()}
        plan={
          isMetered
            ? {
                metered: true,
                name: data?.planName ?? PAID.name,
                desc: credits
                  ? `$${monthly} minimum a month, $${credits.grantedUsd} of usage included. Never blocked at a limit.`
                  : `$${monthly} a month, plus usage past each allowance.`,
                aside: cancelsAt ? `Ends ${shortDate(cancelsAt)}` : renewsAt ? `Next invoice ${shortDate(renewsAt)}` : null,
              }
            : {
                metered: false,
                name: FREE.name,
                desc: `Stops at the limits. ${FREE.buckets} bucket${FREE.buckets === 1 ? "" : "s"}, ${FREE.seats} seat${FREE.seats === 1 ? "" : "s"}.`,
                aside: early ? `Early allowances until ${shortDate(EARLY_ALLOWANCES_END)}` : null,
              }
        }
        canBill={canBill}
        period={periodStart !== null && periodEnd !== null ? { labels, today, start: shortDate(periodStart), end: shortDate(periodEnd) } : null}
        features={features}
        spend={spend}
        payment={isMetered ? { text: cardText, missing: noCard, loading: canBill && paymentMethod.isPending } : null}
        callout={callout}
        paygEstimate={paygEstimate}
        paygIncluded={PAID.creditUsd}
        onUpgrade={canBill ? () => openUpgrade("plan_card") : undefined}
        onPortal={() => void openPortal()}
        portalPending={portal.isPending}
        pricingUrl={`${SITE_URL}/pricing`}
      />
      {upgrade.modal({
        title:
          exhausted.length > 0
            ? `Resume ${exhausted.map((r) => inSentence(r.feature.label)).join(" and ")} now`
            : runningOut
              ? `Keep ${inSentence(runningOut.feature.label)} running`
              : "Never hit a Free limit again",
        desc:
          exhausted.length > 0 && focus
            ? `You used the ${focus.feature.format(focus.granted)} included this month.`
            : canProject
              ? paceUsd <= PAID.creditUsd
                ? `About ${usd(paceUsd)} of usage by ${resetDate}, covered by the $${PAID.creditUsd}.`
                : `About ${usd(paceUsd)} of usage by ${resetDate}: $${PAID.creditUsd} included, the rest on the next invoice.`
              : undefined,
        usage,
      })}
      <UpgradeDone
        open={done}
        onOpenChange={setDone}
        plan={PAID}
        firstInvoice={isMetered && renewsAt ? shortDate(renewsAt) : null}
      />
    </>
  );
}
