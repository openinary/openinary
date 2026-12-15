"use client";

import Link from "next/link";
import { useState } from "react";

import prices from "@/data/provider-prices.json";
import { ourCost, quotes } from "@/lib/provider-costs";
import { cn } from "@/lib/utils";
import { links3 } from "./links";
import { range } from "./range";

const volumes = [25, 50, 75, 100, 150, 250, 400, 500, 750, 1000, 1500, 2500];
const versions = [1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000];
const gb = (v: number) => (v >= 1000 ? `${v / 1000} TB` : `${v} GB`);
const usd = (v: number) => `$${v < 100 ? v.toFixed(2).replace(/\.00$/, "") : Math.round(v).toLocaleString("en-US")}`;
const TICKS = 111;

/** How another bill reads next to ours. It says so when theirs is lower. */
function verdict(theirs: number, ours: number) {
  const ratio = theirs / ours;
  if (theirs === 0) return "Free at this size";
  if (ratio >= 1.95) return `${ratio.toFixed(1)}x more expensive`;
  if (ratio >= 1.03) return `${Math.round((ratio - 1) * 100)}% more expensive`;
  if (ratio <= 0.97) return `${Math.round((1 - ratio) * 100)}% cheaper than us`;
  return "About the same";
}

/** One slider for traffic, one for new versions, and the same month on five bills. */
export function PredictBill() {
  const [volume, setVolume] = useState(5);
  const [made, setMade] = useState(3);
  const month = { deliveredGb: volumes[volume]!, storedGb: volumes[volume]! / 10, newVersions: versions[made]! };
  const ours = ourCost(month);
  const others = quotes(month).sort((a, b) => (b.usd ?? Infinity) - (a.usd ?? Infinity));
  const top = Math.max(ours, ...others.map((o) => o.usd ?? 0));
  const cheapest = Math.min(...others.flatMap((o) => (o.usd === null ? [] : [o.usd])));
  const gain = Math.round((1 - ours / cheapest) * 100);
  const at = (volume / (volumes.length - 1)) * (TICKS - 1);

  return (
    <div className="overflow-hidden rounded-[14px] bg-surface shadow-[inset_0_0_0_0.5px_var(--hair)] ring-1 ring-hair">
      <div className="grid gap-8 border-b-[0.5px] border-hair p-5 sm:p-8 lg:grid-cols-[1fr_250px] lg:gap-14">
        <div>
          <label htmlFor="volume" className="flex items-baseline justify-between font-mono text-[12px] text-ink-10">
            Delivered a month
            <span className="rounded-full px-3 py-1 text-[13px] text-ink-12 tabular-nums ring-1 ring-brand-500">{gb(month.deliveredGb)}</span>
          </label>
          <div className="relative mt-4 h-11">
            <div aria-hidden className="absolute inset-x-0 top-0 flex h-6 items-end justify-between">
              {Array.from({ length: TICKS }, (_, i) => {
                const near = Math.max(0, 1 - Math.abs(i - at) / 7);
                return <span key={i} className={cn("w-px transition-[height] duration-150 motion-reduce:transition-none", near ? "bg-brand-500" : "bg-ink-6")} style={{ height: 7 + near * near * 17 }} />;
              })}
            </div>
            <input
              id="volume"
              type="range"
              min={0}
              max={volumes.length - 1}
              value={volume}
              aria-valuetext={gb(month.deliveredGb)}
              onChange={(e) => setVolume(+e.target.value)}
              className={cn("absolute inset-x-0 bottom-0", range)}
            />
          </div>
          <p className="mt-1.5 flex justify-between font-mono text-[12px] text-ink-10" aria-hidden>
            <span>{gb(volumes[0]!)}</span>
            <span>{gb(volumes.at(-1)!)}</span>
          </p>
          <label htmlFor="made" className="mt-6 flex items-baseline justify-between font-mono text-[12px] text-ink-10">
            New sizes and formats made a month
            <span className="text-[13px] text-ink-12 tabular-nums">{month.newVersions.toLocaleString("en-US")}</span>
          </label>
          <input
            id="made"
            type="range"
            min={0}
            max={versions.length - 1}
            value={made}
            aria-valuetext={month.newVersions.toLocaleString("en-US")}
            onChange={(e) => setMade(+e.target.value)}
            className={cn("mt-2", range)}
          />
        </div>
        <div className="flex flex-col justify-center lg:items-end lg:text-right" aria-live="polite">
          <p className="font-mono text-[12px] text-ink-10">Openinary Cloud</p>
          <p className="mt-2 text-[40px] leading-none font-medium tracking-[-0.04em] tabular-nums">{usd(ours)}</p>
          <p className={cn("mt-3 text-[14px] text-balance", gain > 0 ? "text-brand-strong" : "text-ink-11")}>
            {gain > 0 ? `${gain}% under the cheapest of the four` : "One of the four is cheaper for this month"}
          </p>
        </div>
      </div>
      <div className="p-5 sm:p-8">
        <p className="font-mono text-[12px] text-ink-10">The same month elsewhere</p>
        <ul className="mt-2">
          {others.map((o) => (
            <li key={o.slug} className="py-3.5">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="text-[14px] font-medium">
                  <Link href={links3.compare(o.slug)} className="underline-offset-4 hover:underline">
                    {o.name}
                  </Link>{" "}
                  <span className="font-mono text-[12px] font-normal text-ink-10">
                    {o.plan}
                    {o.usd === null ? "" : `, ${usd(o.usd)}${o.partial ? " before transformations" : ""}`}
                  </span>
                </span>
                <span className="text-[14px] text-ink-11 tabular-nums">{o.usd === null ? "Past its online plans" : verdict(o.usd, ours)}</span>
              </p>
              <Bar share={o.usd === null ? 1 : o.usd / top} dashed={o.usd === null} />
            </li>
          ))}
          <li className="py-3.5">
            <p className="flex items-baseline justify-between text-[14px] font-medium">
              <span>
                Openinary <span className="font-mono text-[12px] font-normal text-ink-10">Pay as you go, {usd(ours)}</span>
              </span>
            </p>
            <Bar share={ours / top} us />
          </li>
        </ul>
        <p className="mt-5 max-w-[860px] text-[13px] leading-5 text-ink-10">
          An estimate from public list prices read on {new Date(`${prices.checkedOn}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}, at the
          yearly rate where there is one. Images only: 250 KB a file, and {gb(month.storedGb)} of originals stored. imgix and Uploadcare also count transformations, which we left out because their price
          isn&apos;t published as a simple rate. ImageKit doesn&apos;t charge for them, so it wins when you make many sizes and serve few.
        </p>
      </div>
    </div>
  );
}

function Bar({ share, us, dashed }: { share: number; us?: boolean; dashed?: boolean }) {
  return (
    <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-ink-12/[0.07]">
      <span
        className={cn("block h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none", us ? "bg-brand-500" : "bg-ink-9", dashed && "opacity-40")}
        style={{ width: `${Math.max(0.6, share * 100)}%` }}
      />
    </span>
  );
}
