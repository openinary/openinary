"use client";

import { UpgradeModal, type UpgradeUsage } from "@openinary/dashboard";
import { PLANS, UPGRADE_PLAN } from "@openinary/plans";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { trackPaywallClosed, trackPaywallViewed, trackPurchaseStarted } from "@/lib/analytics";
import { orpc } from "@/utils/orpc";

/**
 * The v3.1 upgrade dialog, its Stripe checkout and its paywall events, for
 * any page that offers pay as you go. `source` and `focus` go to analytics.
 */
export function useUpgrade(source: string) {
  const [state, setState] = useState<{ focus: string | null; source: string } | null>(null);
  const checkout = useMutation(orpc.billing.checkout.mutationOptions());
  const props = (focus: string | null, from = state?.source ?? source) => ({ source: from, focus, variant: "b" as const });

  const open = (focus: string | null = null, from = source) => {
    setState({ focus, source: from });
    trackPaywallViewed(props(focus, from));
  };
  const close = () => {
    if (state) trackPaywallClosed(props(state.focus, state.source));
    setState(null);
  };
  const go = async () => {
    trackPurchaseStarted(props(state?.focus ?? null));
    try {
      const { paymentUrl } = await checkout.mutateAsync({});
      if (paymentUrl) window.location.href = paymentUrl;
    } catch {
      toast.error("Couldn't open the payment page");
    }
  };

  return {
    open: () => open(),
    /** With the allowance it charts and the button that opened it, for analytics. */
    openFor: open,
    isOpen: state !== null,
    modal: (o: { title?: string; desc?: React.ReactNode; usage?: UpgradeUsage | null }) => (
      <UpgradeModal
        open={state !== null}
        onOpenChange={(v) => !v && close()}
        title={o.title}
        desc={o.desc}
        usage={o.usage}
        plan={PLANS[UPGRADE_PLAN.id]}
        mark={<Logo markOnly className="size-[18px]" />}
        // Stays "Redirecting…" until the page leaves for Stripe.
        pending={checkout.isPending || checkout.isSuccess}
        onContinue={() => void go()}
      />
    ),
  };
}
