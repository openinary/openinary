import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FaqBlock, FinalCta, PageHero, SiteShell, SkyStage, SplitHeading } from "@/components/site/shell";
import { solutionBySlug, solutions } from "@/components/site/solutions-data";
import { ButtonLink, CheckList, Container, ShotTile } from "@/components/site/ui";
import { APP_URL } from "@openinary/site";
import { StartLabel } from "@/components/site/signed-in";

export function generateStaticParams() {
  return solutions.map(({ slug }) => ({ slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = solutionBySlug((await params).slug);
  if (!s) return {};
  return {
    title: `${s.metaTitle} | Openinary`,
    description: s.metaDescription,
    alternates: { canonical: `/solutions/${s.slug}` },
  };
}

export default async function SolutionPage({ params }: { params: Promise<{ slug: string }> }) {
  const s = solutionBySlug((await params).slug);
  if (!s) notFound();

  return (
    <SiteShell>
      <PageHero
        eyebrow={s.audience}
        title={s.title}
        lede={s.lede}
        location={`solution_${s.slug}_hero`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href={APP_URL} data-track-event="cloud_cta_clicked" data-track-prop-location={`solution_${s.slug}_hero`}>
              <StartLabel />
            </ButtonLink>
            {s.next.hero}
          </div>
        }
        note={s.next.heroNote ?? "Free plan, no card required."}
        shot
      />

      <SkyStage tone={s.heroTone}>{s.hero}</SkyStage>

      <Container className="pt-[120px]">
        <SplitHeading title={s.section} />
        <ul className="mt-12 grid gap-3 md:grid-cols-2">
          {s.cards.map((c) => (
            <ShotTile key={c.title} shot={c.shot} title={c.title} body={c.body} shotClassName="aspect-[16/10]" zoom="scale-[1.05] lg:scale-[1.25]">
              <CheckList items={c.checks} className="mt-5" />
            </ShotTile>
          ))}
        </ul>
      </Container>

      <Container className="pt-[120px]">
        <SplitHeading title="Switch in three steps." />
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {s.steps.map((step, i) => (
            <li key={step.title} className="border-t-[0.5px] border-hair pt-5">
              <span className="font-mono text-[12px] leading-4 text-ink-9">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-2 text-[16px] leading-6 font-medium tracking-[-0.015em]">{step.title}</h3>
              <p className="mt-2 max-w-[340px] text-[14px] leading-[22px] tracking-[-0.005em] text-ink-10">{step.body}</p>
            </li>
          ))}
        </ol>
      </Container>

      <FaqBlock title="Before you switch." faqs={s.faqs} ask={s.next.ask} />

      <FinalCta location={`solution_${s.slug}_cta`} title={s.cta} secondary={s.next.final} install={s.next.install ?? false} />
    </SiteShell>
  );
}
