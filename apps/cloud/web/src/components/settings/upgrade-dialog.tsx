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
    label: `${PAID.buckets} buckets or your S3`,
  },
  { icon: SolarAccount, label: `${PAID.seats} seats` },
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
      <DialogContent className="max-w-[468px] gap-0 p-0 max-sm:top-auto max-sm:bottom-0 max-sm:translate-y-0 max-sm:rounded-t-[20px]!">
        <div className="px-6 pt-6">
          <Logo
            markOnly
            className="size-10 drop-shadow-[0_6px_10px_rgb(252_31_28/0.25)]"
          />
          <DialogTitle className="mt-4 whitespace-normal text-balance pr-6 font-semibold text-[22px]/7 tracking-[-0.02em]">
            {title}
          </DialogTitle>
        </div>

        {hero && (
          <div className="mx-6 mt-4 rounded-[14px] bg-ds-subtle p-4 shadow-[inset_0_0_0_1px_var(--ds-border)]">
            {hero}
          </div>
        )}
        {note && (
          <p className="mx-6 mt-2.5 text-[13px] text-muted-foreground tabular-nums">
            {note}
          </p>
        )}

        <div className="mx-6 mt-4 rounded-[14px] px-4 py-3.5 shadow-[0_0_0_1.5px_var(--ds-text),0_4px_12px_-6px_rgb(0_0_0/0.18)]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-semibold text-[15px]">{PAID.name}</span>
            <span className="whitespace-nowrap font-semibold text-xl tracking-[-0.02em]">
              ${PAID.monthlyUsd} per month
              <span className="font-medium text-[12.5px] text-muted-foreground tracking-normal">
                {" "}
                plus tax
              </span>
            </span>
          </div>
          <DialogDescription className="mt-0.5">
            Includes ${PAID.creditUsd} of usage a month.
          </DialogDescription>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {GAINS.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="rounded-[10px] bg-ds-subtle p-2.5 text-[12.5px]/4 text-ds-secondary"
              >
                <Icon className="mb-1.5 size-[18px] text-ds-blue" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        <div className="px-6 pt-4 pb-5">
          <Button
            className="h-11 w-full rounded-[11px] font-semibold text-[15px]"
            disabled={pending}
            onClick={onContinue}
          >
            {pending ? "Redirecting..." : "Continue to payment"}
          </Button>
          <p className="mt-2.5 text-balance text-center text-[12.5px]/5 text-muted-foreground">
            ${PAID.monthlyUsd} plus tax today, renews monthly. Extra usage on
            the next invoice. Cancel anytime.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
