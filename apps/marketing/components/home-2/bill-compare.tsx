"use client";

import { useState } from "react";

import pricing from "@/data/pricing.json";
import { useSlide } from "@/hooks/use-slide";
import { billRows } from "@/lib/bill";
import { cloudinaryCost, openinaryCloudCost, usageForPlan } from "@/lib/pricing";
import { PAYG_SIGNUP_URL } from "@openinary/site";
import { links } from "./links";
import { Arrow } from "./kit";

/** Read off cloudinary.com/pricing on the date shown under the table. */
const CHECKED = "December 15, 2026";
const monthToMonth: Record<string, number> = { plus: 99, advanced: 249 };

const usd = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function BillCompare() {
  const [id, setId] = useState("plus");
  const seg = useSlide();
  const plan = pricing.cloudinary.plans.find((p) => p.id === id)!;
  const usage = usageForPlan(id);
  const rows = billRows(usage);
  const theirs = cloudinaryCost(usage).monthlyUsd;
  const ours = openinaryCloudCost(usage).monthlyUsd;

  return (
    <div>
      <div className="flex justify-center">
        <div ref={seg} className="seg" role="group" aria-label="Cloudinary plan to compare">
          <span className="seg-ind" aria-hidden />
          {[
            ["plus", "Cloudinary Plus"],
            ["advanced", "Cloudinary Advanced"],
          ].map(([value, label]) => (
            <button key={value} type="button" aria-pressed={id === value} onClick={() => setId(value!)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <article className="flex flex-col rounded-[24px] bg-surface p-6 ring-1 ring-hair ring-inset sm:p-8">
          <h3 className="text-[16px] leading-6 font-medium tracking-[-0.015em]">Cloudinary {plan.name}</h3>
          <p className="mt-1 text-[14px] text-ink-10">Everything turned into credits</p>
          <ul className="mt-6 flex-1">
            {rows.map((r) => (
              <li key={r.what} className="flex items-baseline justify-between gap-4 border-t-[0.5px] border-line py-3 text-[14px] leading-[22px]">
                <span>
                  {r.what} <span className="text-[13px] text-ink-10">{r.amount}</span>
                </span>
                <span className="text-ink-11 tabular-nums">{Math.round(r.credits)} credits</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-end justify-between border-t-[0.5px] border-line pt-6">
            <span className="text-[14px] text-ink-10">per month, billed yearly</span>
            <s className="text-[32px] leading-none font-medium tracking-[-0.035em] text-ink-10 tabular-nums decoration-1">{usd(theirs)}</s>
          </p>
        </article>

        <article className="stage flex flex-col rounded-[24px] p-6 sm:p-8">
          <h3 className="text-[16px] leading-6 font-medium tracking-[-0.015em]">Openinary Cloud</h3>
          <p className="mt-1 text-[14px] text-ink-10">The same month, each line at its own price</p>
          <ul className="mt-6 flex-1">
            {rows.map((r) => (
              <li key={r.what} className="flex items-baseline justify-between gap-4 border-t-[0.5px] border-line py-3 text-[14px] leading-[22px]">
                <span>
                  {r.what} <span className="text-[13px] text-ink-10">{r.amount}</span>
                </span>
                <span className="tabular-nums">{usd(r.usd)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-end justify-between border-t-[0.5px] border-line pt-6">
            <span className="text-[14px] text-ink-10">per month, no commitment</span>
            <span aria-live="polite" className="text-[32px] leading-none font-medium tracking-[-0.035em] tabular-nums">
              {usd(ours)}
            </span>
          </p>
          <a
            href={PAYG_SIGNUP_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-track-event="cloud_cta_clicked"
            data-track-prop-location="home2_bill"
            className="btn btn-primary mt-7"
          >
            Start with pay as you go
          </a>
        </article>
      </div>

      <div className="mt-5 flex flex-col gap-3 text-[13px] leading-5 text-ink-10 md:flex-row md:items-start md:justify-between md:gap-10">
        <p className="max-w-[760px]">
          An estimate from public list prices, checked {CHECKED}. Cloudinary {plan.name} is ${monthToMonth[id]} month to month. The usage is
          an example that fits the plan: {pricing.assumptions.avgDeliveredAssetKb} KB per delivered file, and one credit for every 5 video minutes,
          between its SD and HD rates.
        </p>
        <span className="shrink-0">
          <Arrow href={`${links.pricing}#calculator`}>Use your own numbers</Arrow>
        </span>
      </div>
    </div>
  );
}
