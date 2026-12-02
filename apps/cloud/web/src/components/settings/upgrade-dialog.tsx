"use client";

import { SolarAccount, SolarBuckets, SolarUsage } from "@openinary/dashboard";
import { PLANS, UPGRADE_PLAN } from "@openinary/plans";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@openinary/ui";

import { Logo } from "@/components/logo";

const PAID = PLANS[UPGRADE_PLAN.id];

const GAINS = [
  { icon: SolarUsage, label: "No pauses at a limit" },
  {
    icon: SolarBuckets,
    // Two lines at most in a third of the card.
    label: `Your own S3, up to ${PAID.buckets} buckets`,
  },
  { icon: SolarAccount, label: `${PAID.seats} seats for your team` },
];

/**
 * What every "Enable pay as you go" button opens before Stripe: the allowance
 * that brought them here (its real chart), what Pay as you go would cost at
 * their pace, the plan, one button. Designed with the Paywall Designer skill,
 * version B of the A/B pair (paywall/PAYWALL.md, outside the repo).
 */
export function UpgradeDialog({
  open,
  onOpenChange,
  title,
  hero,
  note,
  pending,
  onContinue,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** The allowance's chart, built by the billing tab. */
  hero: React.ReactNode;
  /** "About $0.31 of usage by Dec 14, covered by the $5." Null without a pace yet. */
  note: string | null;
  pending: boolean;
  onContinue: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[440px] gap-0 p-0 max-sm:top-auto max-sm:bottom-0 max-sm:translate-y-0 max-sm:rounded-t-[20px]!">
        <div className="px-6 pt-6">
          <Logo markOnly className="size-8" />
          <DialogTitle className="mt-3 whitespace-normal text-balance pr-6 font-semibold text-[18px]/7">
            {title}
          </DialogTitle>
        </div>

        {hero && (
          <div className="mx-6 mt-4 rounded-[12px] bg-ds-subtle p-3.5 shadow-[inset_0_0_0_1px_var(--ds-border)]">
            {hero}
          </div>
        )}
        {note && (
          <p className="mx-6 mt-2 text-[13px]/5 text-ds-muted tabular-nums">{note}</p>
        )}

        <div className="mx-6 mt-4 mb-6 rounded-[12px] px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--ds-border-strong)]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-medium text-[14px]">{PAID.name}</span>
            <span className="whitespace-nowrap font-semibold text-[15px]">
              ${PAID.monthlyUsd} per month
              <span className="font-normal text-[12px] text-ds-muted"> plus tax</span>
            </span>
          </div>
          <DialogDescription className="mt-0.5 text-[13px]/5">
            Includes ${PAID.creditUsd} of usage a month.
          </DialogDescription>
          <ul className="mt-3 grid grid-cols-3 gap-1.5">
            {GAINS.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="rounded-[9px] bg-ds-subtle px-2.5 py-2 text-[12px]/4 text-ds-secondary"
              >
                <Icon className="mb-1 size-4 text-ds-blue" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-4 border-ds-divider border-t px-6 py-4">
          <p className="flex-1 text-pretty text-[12px]/4 text-ds-muted">
            Renews monthly, extra usage billed after. Cancel anytime.
          </p>
          <Button className="shrink-0" disabled={pending} onClick={onContinue}>
            {pending ? "Redirecting..." : "Continue to payment"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
