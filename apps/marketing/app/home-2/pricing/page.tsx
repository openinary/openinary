import type { Metadata } from "next";

import { BillCompare } from "@/components/home-2/bill-compare";
import { Arrow, Heading, Lead, Section, Title } from "@/components/home-2/kit";
import { pricingFaqs } from "@/components/home-2/pricing-faqs";
import { Calculator } from "@/components/home/calculator/calculator";
import { EveryPlan, PlanCard, plans } from "@/components/site/plans";
import { FaqBlock, FinalCta } from "@/components/site/shell";
import { Container } from "@/components/site/ui";
import { paidPlan } from "@/lib/pricing";

export const metadata: Metadata = { title: "Pricing | Openinary" };

export default function Pricing() {
  return (
    <>
      <Container className="flex flex-col items-center pt-16 text-center md:pt-24">
        <Title as="h1" muted="Not for credits." className="max-w-[900px]">
          Pay for what you serve.
        </Title>
        <Lead className="mt-6 max-w-[500px]">
          Start on the free plan with no card. Past it, usage starts at ${paidPlan.monthlyUsd} a month, with every price on this page.
        </Lead>
      </Container>

      <Container className="mt-14">
        <BillCompare />
      </Container>

      <Section id="plans">
        <Heading center title="Pick where it runs" />
        <div className="mt-12 grid gap-3 md:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard key={plan.name} plan={plan} location="home2_pricing" />
          ))}
        </div>
        <div className="mt-3">
          <EveryPlan />
        </div>
      </Section>

      <Section id="calculator">
        <Heading title="Put in your own numbers" lead="Start from your Cloudinary plan, then move each slider to what you really use." />
        <div className="mt-12">
          <Calculator />
        </div>
      </Section>

      <Section>
        <div className="flex flex-col items-start justify-between gap-8 rounded-[24px] bg-surface p-6 ring-1 ring-hair ring-inset sm:p-8 md:flex-row md:items-center">
          <div>
            <h2 className="text-[16px] leading-6 font-medium tracking-[-0.015em]">Buying for a company?</h2>
            <p className="mt-2 max-w-[560px] text-[14px] leading-[22px] text-ink-10">
              Enterprise adds SSO, a support SLA, a commercial licence and your Cloudinary migration done with you.
            </p>
          </div>
          <Arrow href="/pricing#business">See Enterprise</Arrow>
        </div>
      </Section>

      <FaqBlock title="Before you pay." faqs={pricingFaqs} />
      <FinalCta location="home2_pricing_footer" />
    </>
  );
}
