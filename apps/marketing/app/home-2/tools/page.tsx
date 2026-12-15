import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Bars, Figure, Glow, Lead, Title } from "@/components/home-2/kit";
import { links } from "@/components/home-2/links";
import { FinalCta } from "@/components/site/shell";
import { Container, focusRing } from "@/components/site/ui";
import { cloudinaryCost, openinaryCloudCost, usageForPlan } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Free image tools | Openinary" };

export default function Tools() {
  const usage = usageForPlan("plus");
  const theirs = Math.round(cloudinaryCost(usage).monthlyUsd);
  const ours = Math.round(openinaryCloudCost(usage).monthlyUsd);
  const tools = [
    {
      href: links.converter,
      title: "Will my Cloudinary URLs work?",
      body: "Paste one. Read what stays, what changes and what has no equivalent.",
      figure: (
        <Figure label="res.cloudinary.com/acme/…" value="1 domain" unit="to change, the parameters stay">
          <p className="rounded-lg bg-ink-12/[0.06] px-3.5 py-3 font-mono text-[12px] leading-5 break-all text-brand-strong">cdn.openinary.dev/…/w_800,c_fill/satchel.jpg</p>
        </Figure>
      ),
    },
    {
      href: `${links.pricing}#calculator`,
      title: "What would I pay?",
      body: "Your storage, transformations, video and traffic, on both bills.",
      figure: (
        <Figure label="Cloudinary Plus, same usage" value={`$${ours}`} unit={`instead of $${theirs} a month`}>
          <Bars
            rows={[
              { label: "Cloudinary", value: theirs, text: `$${theirs}` },
              { label: "Openinary", value: ours, text: `$${ours}`, best: true },
            ]}
          />
        </Figure>
      ),
    },
  ];

  return (
    <>
      <Container className="pt-16 md:pt-24">
        <Title as="h1" muted="No email asked." className="max-w-[860px]">
          Free tools for heavy images.
        </Title>
        <Lead className="mt-6 max-w-[480px]">Each one answers a single question. Open it, use it, share the link.</Lead>
        <ul className="mt-16 flex flex-col gap-16 md:gap-20">
          {tools.map((t) => (
            <li key={t.title}>
              <Link href={t.href} className={cn("group grid items-center gap-7 rounded-[24px] lg:grid-cols-[1.3fr_1fr] lg:gap-14", focusRing)}>
                <Glow className="min-h-[340px]">{t.figure}</Glow>
                <span>
                  <span className="block text-[20px] leading-7 font-medium tracking-[-0.02em] text-balance">{t.title}</span>
                  <span className="mt-2 block max-w-[400px] text-[14px] leading-[22px] text-ink-10">{t.body}</span>
                  <span className="btn btn-secondary mt-6">
                    Open the tool
                    <ArrowRight aria-hidden className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
      <FinalCta location="home2_tools_footer" />
    </>
  );
}
