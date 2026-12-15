import { AgentChat } from "./agent-chat";
import { BillCompare } from "./bill-compare";
import { Channels } from "./channels";
import { Arrow, Heading, Lead, Section, Title } from "./kit";
import { links } from "./links";
import { Playground } from "./playground";
import { UrlConverter } from "./url-converter";
import { homeFaqs } from "@/components/site/faqs";
import { IllTerminal } from "@/components/site/illustrations";
import { PlanCard, plans } from "@/components/site/plans";
import { FaqBlock, FinalCta } from "@/components/site/shell";
import { HomeCompose, SecBucket } from "@/components/site/solution-tiles";
import { StorageStrip } from "@/components/site/storage-strip";
import { Body, H3 } from "@/components/site/ui";
import { DOCS_URL } from "@openinary/site";

const exits = [
  { title: "Host it yourself", body: "One command puts the whole engine and its dashboard on your server.", shot: <IllTerminal /> },
  { title: "Read all the code", body: "Cloud and self-hosted run the same engine, in the open under AGPL-3.0.", shot: <HomeCompose /> },
  { title: "Take your files", body: "Originals are plain files in a bucket. Yours, or ours with a download API.", shot: <SecBucket /> },
];

/** Everything under the hero, shared with the Winkfold landing. The props only rename what the analytics see. */
export function Home2Sections({ plansLocation = "home2_plans", ctaLocation = "home2_footer" }: { plansLocation?: string; ctaLocation?: string }) {
  return (
    <>
      <section className="pt-20">
        <p className="text-center text-[14px] text-ink-10">Runs on the storage you already pay for</p>
        <StorageStrip />
      </section>

      <Playground />

      <Channels />

      <Section id="bill">
        <Heading center title="The same month for $26" muted="instead of $89" lead="Cloudinary turns your usage into credits. We charge each line at its price, and you can check the sum." />
        <div className="mt-10">
          <BillCompare />
        </div>
      </Section>

      <Section id="switch">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
          <div className="lg:pt-6">
            <Title muted="Keep the parameters.">Change the domain.</Title>
            <Lead className="mt-5 mb-7 max-w-[420px]">
              Openinary reads the parameters you already write: w_, c_, q_, f_. Paste one of your URLs and see what moves and what doesn&apos;t.
            </Lead>
            <Arrow href={`${DOCS_URL}/migrate-from-cloudinary`}>Read the migration guide</Arrow>
          </div>
          <UrlConverter />
        </div>
      </Section>

      <AgentChat location="home2_agent" />

      <Section>
        <Heading title="Leave whenever you want." muted="It's open source." lead="No export to request and no contract to wait out. The way out is there from day one." />
        <ul className="mt-12 grid gap-x-5 gap-y-10 md:grid-cols-3">
          {exits.map((e) => (
            <li key={e.title}>
              <div className="stage grid aspect-[4/3] place-items-center overflow-hidden rounded-[24px]">
                <div className="max-lg:scale-[0.8]">{e.shot}</div>
              </div>
              <H3 className="mt-[18px]">{e.title}</H3>
              <Body className="mt-1.5">{e.body}</Body>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="plans">
        <Heading center title="Start at $0," muted="pay when you grow" />
        <div className="mt-12 grid gap-3 md:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard key={plan.name} plan={plan} location={plansLocation} />
          ))}
        </div>
        <p className="mt-6 text-center">
          <Arrow href={links.pricing}>See pricing in detail</Arrow>
        </p>
      </Section>

      <FaqBlock title="Before you switch." faqs={homeFaqs} />

      <FinalCta location={ctaLocation} title="Cut the bill, keep the URLs." />
    </>
  );
}
