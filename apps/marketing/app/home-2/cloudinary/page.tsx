import type { Metadata } from "next";
import { Check } from "lucide-react";

import { ComparisonTable, type FeatureCategory } from "@/app/compare/[slug]/comparison-table";
import { compareCopy } from "@/app/compare/[slug]/copy";
import { BillCompare } from "@/components/home-2/bill-compare";
import { Heading, Lead, Section, Title } from "@/components/home-2/kit";
import { UrlConverter } from "@/components/home-2/url-converter";
import { FaqBlock, FinalCta } from "@/components/site/shell";
import { Container, StartButtons } from "@/components/site/ui";
import competitors from "@/data/competitors.json";
import { withPlanFigures } from "@/lib/pricing";
import { DOCS_URL } from "@openinary/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Openinary vs Cloudinary" };

const copy = compareCopy.cloudinary!;

const features: FeatureCategory[] = competitors.features.map((c) => ({
  ...c,
  items: c.items.map((i) => (typeof i.openinary === "string" ? { ...i, openinary: withPlanFigures(i.openinary) } : i)),
}));

const choices = [
  {
    title: "Choose Openinary if",
    items: [
      "You mostly resize, convert and deliver images and video.",
      "You want a bill you can check line by line.",
      "You want your originals in a bucket you own.",
      "You want the option to run the same engine on your server.",
    ],
    ours: true,
  },
  {
    title: "Choose Cloudinary if",
    items: [
      "You need background removal or generative editing.",
      "You stream long videos with adaptive quality.",
      "Your team lives in an asset library with approvals and search.",
      "You want an official SDK for your language, or webhooks.",
    ],
    ours: false,
  },
];

export default function Cloudinary() {
  return (
    <>
      <Container className="flex flex-col items-center pt-16 text-center md:pt-24">
        <Title as="h1" muted="without the credits" className="max-w-[960px]">
          What you use Cloudinary for,
        </Title>
        <Lead className="mt-6 mb-8 max-w-[560px]">
          Openinary covers images, video, uploads and delivery, with nearly the same URLs. It doesn&apos;t do AI editing. Here is how to tell which one you need.
        </Lead>
        <StartButtons location="home2_cloudinary" secondary={{ href: `${DOCS_URL}/migrate-from-cloudinary`, label: "Migration guide" }} className="justify-center" />
      </Container>

      <Section className="md:pt-[90px]">
        <div className="grid gap-4 md:grid-cols-2">
          {choices.map((c) => (
            <article
              key={c.title}
              className={cn("rounded-[24px] p-6 sm:p-8", c.ours ? "stage" : "bg-surface ring-1 ring-hair ring-inset")}
            >
              <h2 className="text-[16px] leading-6 font-medium tracking-[-0.015em]">{c.title}</h2>
              <ul className="mt-5 flex flex-col gap-3">
                {c.items.map((i) => (
                  <li key={i} className="flex gap-3 text-[14px] leading-[22px] text-ink-11">
                    <Check aria-hidden className="mt-[3px] size-4 shrink-0 text-brand-strong" />
                    {i}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </Section>

      <Section>
        <Heading center title="The same month," muted="on both bills" />
        <div className="mt-10">
          <BillCompare />
        </div>
      </Section>

      <Section>
        <Heading title="Try it on one of your URLs" lead="Paste a link from your site. You'll see what stays, what changes and what we can't do." />
        <div className="mt-12">
          <UrlConverter />
        </div>
      </Section>

      <Section>
        <Heading title="Line by line" />
        <div className="mt-12">
          <ComparisonTable features={features} competitorSlug="cloudinary" competitorName="Cloudinary" />
        </div>
      </Section>

      <FaqBlock title="Before you switch." faqs={copy.faqs} />
      <FinalCta location="home2_cloudinary_footer" />
    </>
  );
}
