import type { Metadata } from "next";
import Link from "next/link";

import { pricingFaqs } from "@/components/home-2/pricing-faqs";
import { PredictBill } from "@/components/home-3/bill";
import { CompareCards } from "@/components/home-3/compare-cards";
import { Block, Head } from "@/components/home-3/kit";
import { EveryPlan, PlanCard, plans } from "@/components/site/plans";
import { FaqBlock, FinalCta } from "@/components/site/shell";
import { Container, focusRing } from "@/components/site/ui";
import { paidPlan } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pricing | Openinary" };

export default function Pricing() {
  return (
    <>
      <Container className="pt-20 md:pt-28">
        <Head as="h1" title={<>Four prices. <br className="max-sm:hidden" />One bill you can guess.</>}>
          <p>Free to start, no card required. Past the free plan it&apos;s ${paidPlan.monthlyUsd} minimum usage a month, and that includes ${paidPlan.creditUsd} of usage.</p>
        </Head>
        <div className="mt-14 grid gap-3 md:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard key={plan.name} plan={plan} location="home3_pricing" />
          ))}
        </div>
        <div className="mt-3">
          <EveryPlan />
        </div>
        <p className="mt-5 text-[14px] leading-6 text-ink-10">
          SSO, a support SLA or a commercial licence:{" "}
          <Link href="/pricing#business" className={cn("rounded-[3px] text-brand-strong underline-offset-4 hover:underline", focusRing)}>
            see Enterprise
          </Link>
          .
        </p>
      </Container>

      <Block id="bill">
        <Head title="Model your bill. Compare your current one.">
          <p>Same month, five providers. When one of them costs less than us, the page says so.</p>
        </Head>
        <div className="mt-12">
          <PredictBill />
        </div>
      </Block>

      <FaqBlock title="Before you pay." faqs={pricingFaqs} />

      <Block>
        <Head title="Compare one by one" />
        <div className="mt-10">
          <CompareCards />
        </div>
      </Block>

      <FinalCta location="home3_pricing_footer" />
    </>
  );
}
