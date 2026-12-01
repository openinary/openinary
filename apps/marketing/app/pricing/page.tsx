import type { Metadata } from "next";
import { ArrowRight, Check, Minus } from "lucide-react";

import { TalkToUs } from "@/components/site/enterprise-form";
import { Calculator } from "@/components/home/calculator/calculator";
import { EveryPlan, PlanCard, PlanStrip, plans } from "@/components/site/plans";
import { creditBuysLines, freePlan, paidPlan, rateLines } from "@/lib/pricing";
import { FaqBlock, FinalCta, PageHero, SiteShell, SplitHeading } from "@/components/site/shell";
import { Container, buttonClass } from "@/components/site/ui";
import { DOCS_URL } from "@openinary/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Pricing | Openinary",
  description:
    "Openinary Cloud with a free plan and published usage rates, the open-source engine on your servers, or Enterprise: SSO, a support SLA, a commercial licence and your Cloudinary migration done for you.",
  alternates: { canonical: "/pricing" },
};

type Cell = string | boolean;
const table: { group: string; sub: string; rows: [string, Cell, Cell, Cell][] }[] = [
  {
    group: "What it costs",
    sub: `Free includes a small allowance and stops at it. ${paidPlan.name} charges each unit at its price, and the first $${paidPlan.creditUsd} of usage each month is covered by the minimum.`,
    rows: [
      ["Price", `$${freePlan.monthlyUsd}`, `$${paidPlan.monthlyUsd} minimum usage / month`, "$0, your servers"],
      ["Usage included", false, `$${paidPlan.creditUsd} / month`, false],
      ...rateLines.map(
        (r, i) => [r.label, r.free, r.value, i === 0 ? "Your bucket" : "Your hardware"] as [string, Cell, Cell, Cell],
      ),
      ["Past what is included", "Stops with a 402", "Billed per unit", "Your hardware"],
      ["Buckets", String(freePlan.buckets), `${paidPlan.buckets}+`, "Your choice"],
      ["Team members", String(freePlan.seats), `${paidPlan.seats}+`, "Your choice"],
    ],
  },
  {
    group: "Delivery and API",
    sub: "Same transformation syntax everywhere.",
    rows: [
      ["URL transformations", true, true, true],
      ["Video with ready-time estimates", true, true, true],
      ["Drop-in React uploader", true, true, true],
      ["Signed delivery URLs", false, false, true],
      ["Warm the cache on upload", false, false, true],
      ["Full queue admin API", false, false, true],
    ],
  },
  {
    group: "Running it",
    sub: "Who looks after the servers.",
    rows: [
      ["Servers, storage and CDN", "We do", "We do", "You do"],
      ["Updates", "Automatic", "Automatic", "One command"],
      ["Card required", "No", "At checkout", "No"],
    ],
  },
];

const billingFaqs = [
  {
    question: "What happens when I hit the Free limits?",
    answer:
      "Requests that would go past them return 402 until the monthly allowance resets. Storage is cumulative and does not reset. Enable pay as you go from Settings, Plan, to keep serving past the allowance.",
  },
  {
    question: "How is video metered?",
    answer:
      "On how long the transform ran, not on how long the video is. Cached deliveries never count as transformations, so a popular video costs one encode.",
  },
  {
    question: "What does pay as you go cost?",
    answer: `$${paidPlan.monthlyUsd} minimum usage a month, which includes $${paidPlan.creditUsd} of usage. Every resource is charged at the price in the table, in dollars. Past $${paidPlan.creditUsd}, you only pay for the extra usage. A quiet month costs $${paidPlan.monthlyUsd} and nothing more.`,
  },
  {
    question: `What does $${paidPlan.creditUsd} of usage cover?`,
    answer: `Any mix of resources at their listed prices. Spent on one alone, it covers ${creditBuysLines.join(", or ")}. Storage is charged by the day it is held, so a file kept for half the month costs half.`,
  },
  {
    question: "Can I self-host for free?",
    answer: (
      <>
        Yes. Openinary is open source under the AGPL-3.0, so you can run the engine and dashboard on your own servers
        with your own bucket. You pay your own hosting, and your own time. The{" "}
        <a href={`${DOCS_URL}/quickstart`}>quickstart</a> gets you there in one command.
      </>
    ),
  },
  {
    question: "How accurate is the calculator?",
    answer:
      "It uses public list prices and a fixed average file size to turn requests into bandwidth. It's an estimate to compare orders of magnitude, not a quote, and Openinary does not guarantee any saving.",
  },
  {
    question: "Do you offer volume pricing?",
    answer:
      "Yes, as part of Enterprise, for large or steady workloads. Tell us your monthly volumes through Talk to us and we will work out a rate.",
  },
  {
    question: "Do I need a commercial licence?",
    answer:
      "Most teams don't. Running the stock engine, even inside a hosted product, is fine under the AGPL-3.0. You need one when you ship Openinary inside software your customers run, or when you change the code and don't want to publish those changes. Not sure where you stand? Ask us, and we will tell you plainly, including when the answer is no.",
  },
  {
    question: "Are SSO, roles and audit logs available today?",
    answer:
      "Roles are, on Cloud teams and self-hosted. Self-hosted Openinary also signs in with OIDC. SAML and audit logs are in early access, built with our first Enterprise customers in the order they need them. If one is a must-have before you sign, say so and we will give you a date in writing.",
  },
  {
    question: "What does the Cloudinary migration include?",
    answer: (
      <>
        On Enterprise, we run it with you: copy your originals into your bucket with our{" "}
        <a href={`${DOCS_URL}/migrate-from-cloudinary`}>migration script</a>, map your transformation URLs, and switch
        traffic page by page while Cloudinary keeps serving the rest. It costs nothing on top of the contract.
      </>
    ),
  },
];

const business = [
  {
    name: "Enterprise",
    topic: "enterprise" as const,
    cta: "Talk about Enterprise",
    sub: "On your servers or managed",
    blurb: "For teams who need it signed off by security, legal and finance.",
    lines: [
      "Roles and permissions",
      "SSO with OIDC, SAML in early access",
      "Audit logs (early access)",
      "Support SLA and a named engineer",
      "A say in the roadmap",
      "Volume rates on Cloud",
    ],
  },
  {
    name: "Commercial licence",
    topic: "licence" as const,
    cta: "Ask about a licence",
    sub: "Openinary without the AGPL",
    blurb: "For products that ship Openinary to their own customers.",
    lines: [
      "Embed it in a proprietary product",
      "Keep your changes private",
      "Ship it on your customers' servers",
      "A contract your legal team can sign",
    ],
  },
  {
    name: "Cloudinary migration",
    topic: "migration" as const,
    cta: "Plan my migration",
    sub: "Included with Enterprise",
    blurb: "We move you over, and nothing goes dark while we do.",
    lines: [
      "Originals copied into your bucket",
      "Transformation URLs mapped to Openinary",
      "Traffic switched page by page",
      "Cloudinary serves the rest until you're done",
    ],
  },
];

export default function PricingPage() {
  return (
    <SiteShell>
      <PageHero
        title="A bill you can predict."
        lede="Start free, no card. Past the free plan, every unit at its published price. No credits to decode."
        location="pricing_hero"
        shot
        secondary={{ href: "#calculator", label: "Compare with Cloudinary", event: "pricing_calculator_clicked" }}
        center
      />

      <Container className="mt-12 grid gap-3 md:grid-cols-3">
        {plans.map((plan) => (
          <PlanCard key={plan.name} plan={plan} location="pricing" />
        ))}
      </Container>
      <Container className="mt-5 flex flex-col gap-2 text-[13px] leading-5 tracking-[-0.01em] md:flex-row md:items-center md:justify-between">
        <span className="text-ink-10">Every account starts on Free. No card required.</span>
        <a href="#business" className="eyebrow-link text-[13px]">
          Need SSO or an SLA? See Enterprise
          <ArrowRight aria-hidden className="size-3.5" />
        </a>
      </Container>
      <Container className="mt-12 flex flex-col gap-3">
        <PlanStrip location="pricing" />
        <EveryPlan />
      </Container>

      <Container id="business" className="scroll-mt-6 pt-[120px]">
        <SplitHeading title="Running it for a business?" />
        <div className="mt-10 grid gap-3 md:grid-cols-3">
          {business.map((b) => (
            <div key={b.name} className="plan-card flex flex-col rounded-[16px] p-6">
              <h3 className="text-[20px] leading-7 font-medium tracking-[-0.02em] text-ink-12">{b.name}</h3>
              <p className="mt-1 text-[14px] leading-5 text-ink-muted">{b.sub}</p>
              <p className="mt-4 min-h-10 text-[14px] leading-[22px] text-ink-10">{b.blurb}</p>
              <TalkToUs location={`pricing_${b.topic}`} topic={b.topic} className={buttonClass(b.topic === "enterprise" ? "primary" : "secondary", "mt-6 w-full")}>
                {b.cta}
              </TalkToUs>
              <ul className="mt-6 flex flex-1 flex-col space-y-3 border-t-[0.5px] border-hair pt-6">
                {b.lines.map((l) => (
                  <li key={l} className="flex gap-2.5 text-[14px] leading-5 text-ink-11">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-strong" />
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Container>

      <Container id="calculator" className="scroll-mt-6 pt-[120px]">
        <SplitHeading title="Cloudinary's features, without Cloudinary's bill." />
        <div className="mt-10">
          <Calculator />
        </div>
      </Container>

      <Container className="pt-[120px]">
        <SplitHeading title="Every difference, in one table." />
        <div className="mt-12 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b-[0.5px] border-hair">
                <th className="w-[34%] p-4 pl-0 align-bottom text-[13px] font-normal text-ink-10">Prices billed monthly</th>
                {[
                  ["Free tier", "$0/month"],
                  [paidPlan.name, `$${paidPlan.monthlyUsd} minimum usage`],
                  ["Self-hosted", "$0, your servers"],
                ].map(([name, sub]) => (
                  <th key={name} className="p-4 font-normal">
                    <span className="block text-[15px] font-medium text-ink-12">{name}</span>
                    <span className="block text-[13px] text-ink-10">{sub}</span>
                  </th>
                ))}
              </tr>
            </thead>
            {table.map((g) => (
              <tbody key={g.group}>
                <tr>
                  <th colSpan={4} className="px-0 pt-10 pb-3 font-normal">
                    <span className="block text-[15px] font-medium text-ink-12">{g.group}</span>
                    <span className="block text-[13px] text-ink-10">{g.sub}</span>
                  </th>
                </tr>
                {g.rows.map(([label, ...cells]) => (
                  <tr key={label} className="border-t-[0.5px] border-hair">
                    <td className="py-3.5 pr-4 text-ink-11">{label}</td>
                    {cells.map((c, i) => (
                      <td key={i} className={cn("px-4 py-3.5 text-ink-12", i === 0 && "bg-surface")}>
                        {c === true ? (
                          <Check aria-label="Included" className="size-4 text-brand-strong" />
                        ) : c === false ? (
                          <Minus aria-label="Not included" className="size-4 text-ink-9" />
                        ) : (
                          c
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <div className="mt-4 text-[12px] text-ink-10">
          From the Cloud documentation. Running something bigger?{" "}
          <TalkToUs location="pricing_table" className="text-ink-11 underline decoration-ink-6 underline-offset-4 hover:text-ink-12" />
          .
        </div>
      </Container>

      <FaqBlock
        title="Billing questions."
        faqs={billingFaqs}
      />

      <FinalCta location="pricing_cta" />
    </SiteShell>
  );
}
