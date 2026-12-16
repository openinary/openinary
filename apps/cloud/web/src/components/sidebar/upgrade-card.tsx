"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Skeleton } from "skullet/react";

import { Btn, I, useHydrated, useOnboarding } from "@openinary/dashboard";
import { useSettingsPage } from "@/components/settings/use-settings-page";
import { FEATURES, isMeteredPlan, usageRatio } from "@/lib/usage";
import { PLANS, UPGRADE_PLAN } from "@openinary/plans";
import { orpc } from "@/utils/orpc";

/**
 * How much of the Free allowance has to be spent before the upsell gets a
 * whole card. Under it, an account that has finished onboarding but barely
 * used anything is shown a single quiet button instead: the offer is there
 * without a pitch for a limit they are nowhere near.
 */
const UPSELL_AT = 0.35;

// ponytail: per browser, not per workspace; key it by account if people juggle several Free ones.
const DISMISSED_UNTIL = "notice:upgrade-until";

const PAID = PLANS[UPGRADE_PLAN.id];
const UPSELL_COPY = `$${PAID.monthlyUsd} minimum usage, which includes $${PAID.creditUsd} of usage every month. After that, nothing stops: you only pay for extra usage.`;

/**
 * The notice card above the sidebar's footer: the Free -> Pay as you go
 * upsell, once the account is set up and has spent UPSELL_AT of its
 * allowance. Below that, the offer stays on the Billing page rather than
 * pitching a limit the account is nowhere near. Dismissed, it stays away until
 * the monthly allowances reset.
 */
export function UpgradeCard() {
  const hydrated = useHydrated();
  const { isPending } = useQuery(orpc.usage.get.queryOptions());
  const { isReady } = useOnboarding();
  const [dismissed, setDismissed] = useState(false);
  // Client-only, so the skeleton can recall its last shape. Mounted from the
  // first paint: skullet remembers whether the card showed last time under
  // this id, so the slot keeps its height (or none) instead of popping in.
  // Dismissed is decided out here, so no skeleton of the card shows either.
  if (!hydrated || dismissed || Number(localStorage.getItem(DISMISSED_UNTIL)) > Date.now()) return null;
  return (
    <Skeleton id="upgrade-card" loading={!isReady || isPending} label="Loading">
      <UpgradeCardContent onDismiss={() => setDismissed(true)} />
    </Skeleton>
  );
}

function UpgradeCardContent({ onDismiss }: { onDismiss: () => void }) {
  const { data } = useQuery(orpc.usage.get.queryOptions());
  const setSettingsTab = useSettingsPage();
  // Not isComplete: switching to pay as you go is one of its steps, so on Free it never is.
  const { isSetUp, isReady } = useOnboarding();

  if (!isReady || !isSetUp) return null;
  const free = data && !isMeteredPlan(data.planId) ? data : null;
  if (!free || usageRatio(free.features) < UPSELL_AT) return null;

  return (
    <div className="notice v31-in">
      <div style={{ display: "flex", alignItems: "center" }}>
        <b>Raise your limits</b>
        <button
          type="button"
          className="iconbtn"
          aria-label="Dismiss"
          style={{ marginLeft: "auto", width: 20, height: 20 }}
          onClick={() => {
            const resetsAt = FEATURES.map((f) => free.features[f.id]?.resetsAt).find((t) => typeof t === "number");
            localStorage.setItem(DISMISSED_UNTIL, String(resetsAt ?? Date.now() + 30 * 86_400_000));
            onDismiss();
          }}
        >
          <I n="x" s="xs" />
        </button>
      </div>
      <div className="q" style={{ margin: "3px 0 10px" }}>
        {UPSELL_COPY}
      </div>
      <Btn v="sm pri" onClick={() => setSettingsTab("billing", "sidebar")}>
        {UPGRADE_PLAN.cta}
      </Btn>
    </div>
  );
}
