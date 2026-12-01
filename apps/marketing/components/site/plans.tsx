import Link from "next/link";
import { Check } from "lucide-react";

import { Pill, buttonClass } from "@/components/site/ui";
import { APP_URL, DOCS_URL, PAYG_PLAN_PARAM, PAYG_SIGNUP_URL } from "@openinary/site";
import { freeLines, freePlan, paidLines, paidPlan } from "@/lib/pricing";

/**
 * The plan cards, shared by the homepage teaser and /pricing. Every figure
 * comes from @openinary/plans, the same catalog the calculator and the
 * dashboard read, so none of them can quote different numbers.
 */

export type Plan = {
  name: string;
  badge?: string;
  price: string;
  unit: string;
  sub: string;
  blurb: string;
  cta: { label: string; href: string; event: string; plan?: string };
  primary?: boolean;
  lines: string[];
};

export const plans: Plan[] = [
  {
    name: "Self-hosted",
    price: "$0",
    unit: "forever",
    sub: "On a server you run",
    blurb: "The whole engine and dashboard on your own infrastructure, with your own bucket.",
    cta: { label: "Self-host guide", href: `${DOCS_URL}/quickstart`, event: "self_host_clicked" },
    lines: [
      "Unlimited files and transformations",
      "Images, video, audio and 3D",
      "Dashboard, API keys and logs",
      "AGPL-3.0 code on GitHub",
    ],
  },
  {
    name: "Free tier",
    badge: "No card required",
    price: `$${freePlan.monthlyUsd}`,
    unit: "/month",
    sub: "Managed",
    blurb: "We run it for you: storage, transforms, video queue and CDN.",
    cta: { label: "Start for free", href: APP_URL, event: "cloud_cta_clicked" },
    primary: true,
    lines: freeLines,
  },
  {
    name: paidPlan.name,
    price: `$${paidPlan.monthlyUsd}`,
    unit: "minimum usage / month",
    sub: "Managed",
    blurb: "Nothing stops at the free allowance, and you can connect your own S3 buckets.",
    // The app keeps the plan param through sign-up and opens the onboarding's
    // plan step on Pay as you go, one click from the checkout.
    cta: {
      label: "Start with pay as you go",
      href: PAYG_SIGNUP_URL,
      event: "cloud_cta_clicked",
      plan: PAYG_PLAN_PARAM,
    },
    lines: paidLines,
  },
];

/*
 * Each card's header: a very light, abstract drawing that only hints at the
 * plan. Hairlines in the ink, one touch of brand blue, a faint blue wash from
 * the top, faded into the card. No text, no figures, no motion.
 * Self-hosted: two server units. Free tier: a loose grid of tiles. Pay as you
 * go: usage that moves up and down over time.
 */
const arts = ["server", "tiles", "usage"] as const;
type Art = (typeof arts)[number];

const hair = "color-mix(in srgb, var(--ink-12) 14%, transparent)";
const faint = "color-mix(in srgb, var(--ink-12) 8%, transparent)";
const accent = "color-mix(in srgb, var(--brand) 45%, transparent)";

function PlanArt({ kind }: { kind: Art }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 400 120"
      preserveAspectRatio="xMidYMin slice"
      fill="none"
      className="plan-art h-[120px] w-full shrink-0 bg-[radial-gradient(90%_110%_at_50%_0,color-mix(in_srgb,var(--brand)_8%,transparent),transparent_70%)]"
    >
      {kind === "server" &&
        [16, 52].map((y, i) => (
          <g key={y}>
            <rect x="96" y={y} width="208" height="30" rx="8" stroke={hair} />
            {/* Vents on the left, a drive bay in the middle, two lights on the right. */}
            {[112, 119, 126, 133].map((x) => (
              <line key={x} x1={x} y1={y + 9} x2={x} y2={y + 21} stroke={hair} strokeLinecap="round" />
            ))}
            <rect x="152" y={y + 10} width="78" height="10" rx="3" stroke={hair} />
            <line x1="160" y1={y + 15} x2={i === 0 ? 196 : 182} y2={y + 15} stroke={i === 0 ? accent : hair} strokeLinecap="round" />
            <circle cx="274" cy={y + 15} r="2.25" fill={i === 0 ? accent : hair} />
            <circle cx="284" cy={y + 15} r="2.25" fill={hair} />
          </g>
        ))}
      {kind === "tiles" &&
        Array.from({ length: 21 }, (_, i) => {
          const col = i % 7;
          const row = Math.floor(i / 7);
          return (
            <rect
              key={i}
              x={98 + col * 30}
              y={18 + row * 30}
              width="22"
              height="22"
              rx="6"
              stroke={i === 9 ? accent : faint}
              fill={i === 9 ? "color-mix(in srgb, var(--brand) 12%, transparent)" : "none"}
            />
          );
        })}
      {kind === "usage" && (
        <>
          <defs>
            <linearGradient id="plan-usage-wash" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--brand)" stopOpacity="0.14" />
              <stop offset="1" stopColor="var(--brand)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M-10 70 C20 64 38 50 62 56 S98 78 124 66 S160 34 188 42 S224 72 252 60 S290 30 318 40 S356 64 410 46 V110 H-10 Z" fill="url(#plan-usage-wash)" />
          <path d="M-10 70 C20 64 38 50 62 56 S98 78 124 66 S160 34 188 42 S224 72 252 60 S290 30 318 40 S356 64 410 46" stroke={accent} strokeWidth="1.25" />
          
        </>
      )}
    </svg>
  );
}

export function PlanCard({ plan, location }: { plan: Plan; location: string }) {
  const art = arts[plans.indexOf(plan) % arts.length] ?? "server";
  return (
    <article
      data-chosen={plan.primary || undefined}
      className="plan-card flex flex-col overflow-hidden rounded-[16px] text-left"
    >
      <PlanArt kind={art} />
      <div className="relative -mt-8 flex flex-1 flex-col px-6 pb-6">
        <h3 className="flex flex-wrap items-center gap-2 text-[20px] leading-7 font-medium tracking-[-0.02em] text-ink-12">
          {plan.name}
          {plan.badge ? <Pill>{plan.badge}</Pill> : null}
        </h3>
        <p className="mt-1 text-[14px] leading-5 tracking-[-0.01em] text-ink-muted">{plan.sub}</p>
        <p className="mt-6 flex items-baseline gap-1">
          <span className="text-[40px] leading-[44px] font-medium tracking-[-0.04em] text-ink-12 tabular-nums">{plan.price}</span>
          <span className="text-[14px] leading-5 text-ink-10">{plan.unit}</span>
        </p>
        <p className="mt-1 min-h-10 text-[13px] leading-5 text-ink-10">{plan.blurb}</p>
        <Link
          href={plan.cta.href}
          {...(plan.cta.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          data-track-event={plan.cta.event}
          data-track-prop-location={location}
          {...(plan.cta.plan && { "data-track-prop-plan": plan.cta.plan })}
          className={buttonClass(plan.primary ? "primary" : "secondary", "mt-6 w-full")}
        >
          {plan.cta.label}
        </Link>
        <div className="mt-6 border-t-[0.5px] border-hair pt-6">
          <p className="text-[13px] leading-5 font-medium tracking-[-0.01em] text-ink-12">Includes</p>
          <ul className="mt-3 space-y-3">
            {plan.lines.map((l) => (
              <li key={l} className="flex items-start gap-2.5 text-[14px] leading-5 tracking-[-0.01em] text-ink-11">
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-strong" />
                {l}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

/** The wide strip under the cards: Enterprise, and the way to the calculator. */
export function PlanStrip({ location }: { location: string }) {
  const cell = "flex flex-col justify-between gap-4 rounded-[16px] bg-tile p-6 sm:flex-row sm:items-center";
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className={cell}>
        <div>
          <p className="flex items-center gap-2 text-[16px] font-medium tracking-[-0.015em]">
            Enterprise <Pill>Custom</Pill>
          </p>
          <p className="mt-1.5 text-[14px] leading-[22px] text-ink-10">SSO, a support SLA, a commercial licence and your Cloudinary migration done for you.</p>
        </div>
        <Link
          href="/pricing#business"
          data-track-event="enterprise_details_clicked"
          data-track-prop-location={location}
          className={buttonClass("secondary")}
        >
          See Enterprise
        </Link>
      </div>
      <div className={cell}>
        <div>
          <p className="flex items-center gap-2 text-[16px] font-medium tracking-[-0.015em]">
            Leaving Cloudinary? <Pill tone="green">Calculator</Pill>
          </p>
          <p className="mt-1.5 text-[14px] leading-[22px] text-ink-10">Put in what you use today and see both bills side by side.</p>
        </div>
        <Link href="/pricing#calculator" className={buttonClass("secondary")}>
          Compare costs
        </Link>
      </div>
    </div>
  );
}

/** Line every plan shares, under the cards on /pricing. */
export const everyPlan = [
  "Images, video, audio and 3D files",
  "Transformations from the URL",
  "AVIF and WebP picked per browser",
  "Same transformation syntax",
  "Drop-in React file uploader",
  "API keys and delivery logs",
];

export function EveryPlan() {
  return (
    <div className="grid gap-4 rounded-[16px] bg-tile p-6 md:grid-cols-[200px_1fr]">
      <p className="text-[16px] font-medium tracking-[-0.015em] text-ink-12">Every plan includes</p>
      <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {everyPlan.map((l) => (
          <li key={l} className="flex gap-2.5 text-[14px] text-ink-11">
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-strong" />
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}
