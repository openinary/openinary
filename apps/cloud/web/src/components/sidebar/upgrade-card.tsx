"use client";

import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "skullet/react";

import { Btn, useHydrated, useOnboarding } from "@openinary/dashboard";
import { useSettingsPage } from "@/components/settings/use-settings-page";
import { isMeteredPlan, usageRatio } from "@/lib/usage";
import { PLANS, UPGRADE_PLAN } from "@openinary/plans";
import { orpc } from "@/utils/orpc";

/**
 * How much of the Free allowance has to be spent before the upsell gets a
 * whole card. Under it, an account that has finished onboarding but barely
 * used anything is shown a single quiet button instead: the offer is there
 * without a pitch for a limit they are nowhere near.
 */
const UPSELL_AT = 0.35;

const PAID = PLANS[UPGRADE_PLAN.id];
const UPSELL_COPY = `$${PAID.monthlyUsd} minimum usage, which includes $${PAID.creditUsd} of usage every month. After that, nothing stops: you only pay for extra usage.`;

/**
 * The notice card above the sidebar's footer: the Free -> Pay as you go
 * upsell, once the account has finished onboarding and spent UPSELL_AT of its
 * allowance. Below that, the offer stays on the Billing page rather than
 * pitching a limit the account is nowhere near.
 */
export function UpgradeCard() {
  const hydrated = useHydrated();
  const { isPending } = useQuery(orpc.usage.get.queryOptions());
  const { isReady } = useOnboarding();
  // Client-only, so the skeleton can recall its last shape. Mounted from the
  // first paint: skullet remembers whether the card showed last time under
  // this id, so the slot keeps its height (or none) instead of popping in.
  if (!hydrated) return null;
  return (
    <Skeleton id="upgrade-card" loading={!isReady || isPending} label="Loading">
      <UpgradeCardContent />
    </Skeleton>
  );
}

function UpgradeCardContent() {
  const { data } = useQuery(orpc.usage.get.queryOptions());
  const setSettingsTab = useSettingsPage();
  const { isComplete, isReady } = useOnboarding();

  if (!isReady || !isComplete) return null;
  const free = data && !isMeteredPlan(data.planId) ? data : null;
  if (!free || usageRatio(free.features) < UPSELL_AT) return null;

  return (
    <div className="notice v31-in">
      <b>Raise your limits</b>
      <div className="q" style={{ margin: "3px 0 10px" }}>
        {UPSELL_COPY}
      </div>
      <Btn v="sm pri" onClick={() => setSettingsTab("billing", "sidebar")}>
        {UPGRADE_PLAN.cta}
      </Btn>
    </div>
  );
}
