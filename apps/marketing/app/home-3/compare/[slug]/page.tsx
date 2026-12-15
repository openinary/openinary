import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ComparisonTable, type FeatureCategory } from "@/app/compare/[slug]/comparison-table";
import { compareCopy } from "@/app/compare/[slug]/copy";
import { PredictBill } from "@/components/home-3/bill";
import { CompareCards } from "@/components/home-3/compare-cards";
import { LiveDashboard } from "@/components/home-3/demo/live";
import { Block, Cta, Head } from "@/components/home-3/kit";
import { rivals } from "@/components/home-3/links";
import { FaqBlock, FinalCta } from "@/components/site/shell";
import { Container } from "@/components/site/ui";
import competitors from "@/data/competitors.json";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => rivals.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Openinary vs ${rivals.find((r) => r.slug === slug)?.name}` };
}

// The calculator carries prices read on a known date, so the table's older price rows stay out.
const features = (competitors.features as FeatureCategory[]).map((c) => ({ ...c, items: c.items.filter((i) => i.name !== "Paid plans from" && i.name !== "Free tier") }));

export default async function ComparePage({ params }: Props) {
  const { slug } = await params;
  const rival = rivals.find((r) => r.slug === slug);
  const copy = compareCopy[slug];
  if (!rival || !copy) notFound();

  return (
    <>
      <Container className="pt-20 md:pt-28">
        <Head
          as="h1"
          title={
            <>
              Openinary <span className="text-ink-10">vs</span> {rival.name}
            </>
          }
        >
          <p>{rival.line}</p>
        </Head>
        <Cta location={`home3_compare_${slug}`} className="mt-8" />
      </Container>

      <div className="mx-auto max-w-[1240px] px-5 pt-14">
        <LiveDashboard start="/get-started/images" className="h-[640px]" />
      </div>

      <Block>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-20">
          <Head title="What's the difference?" />
          <p className="text-[16px] leading-[26px] text-ink-11">{copy.difference}</p>
        </div>
        <div className="mt-14 grid gap-4 md:grid-cols-2">
          <Choose title="Choose Openinary if" items={copy.chooseUs} us />
          <Choose title={`Choose ${rival.name} if`} items={copy.chooseThem} />
        </div>
      </Block>

      <Block>
        <Head title="The same month on both bills.">
          <p>Set your traffic. {rival.name} is in the list, next to the three others.</p>
        </Head>
        <div className="mt-12">
          <PredictBill />
        </div>
      </Block>

      <Block>
        <Head title="At a glance" />
        <div className="mt-10">
          <ComparisonTable features={features} competitorSlug={slug} competitorName={rival.name} />
        </div>
      </Block>

      <FaqBlock title="Before you switch." faqs={copy.faqs} />

      <Block>
        <Head title="Other comparisons" />
        <div className="mt-10">
          <CompareCards except={slug} />
        </div>
      </Block>

      <FinalCta location={`home3_compare_${slug}_footer`} />
    </>
  );
}

function Choose({ title, items, us }: { title: string; items: string[]; us?: boolean }) {
  return (
    <div className={cn("rounded-[14px] p-6 ring-1 sm:p-8", us ? "bg-surface ring-brand-500/50" : "ring-hair")}>
      <h3 className="text-[16px] leading-6 font-medium tracking-[-0.015em]">{title}</h3>
      <ul className="mt-5 flex flex-col gap-4">
        {items.map((item) => (
          <li key={item} className="border-l border-hair pl-4 text-[14px] leading-[22px] text-ink-11">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
