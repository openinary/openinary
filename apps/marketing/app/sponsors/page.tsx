import type { Metadata } from "next";

import { FaqBlock, PageHero, SiteShell, SplitHeading } from "@/components/site/shell";
import { ButtonLink, Container, InfoTile } from "@/components/site/ui";
import { getTransparency } from "@/lib/transparency";

export const metadata: Metadata = {
  title: "Founding sponsors | Openinary",
  description:
    "Put your hosting or storage in front of developers who run their own media server. Three founding places, $100 a month.",
  alternates: { canonical: "/sponsors" },
};

// The figures are the live ones from /transparency.
export const dynamic = "force-dynamic";

const SPONSORS_URL = "https://github.com/sponsors/openinary";
const CONTACT_URL = `mailto:hello@openinary.dev?subject=${encodeURIComponent("Founding sponsor")}`;

const number = new Intl.NumberFormat("en-US");

const included = [
  { title: "Your logo in the README", body: "On the GitHub repository, with a link to the page you choose." },
  { title: "Your logo on openinary.dev", body: "On this page and in the footer of every page." },
  { title: "A mention in the docs", body: "On the storage or deployment page that matches what you sell, labelled as sponsored." },
  { title: "A monthly report", body: "The clicks measured on the site, good month or bad. README links carry UTM tags so you can count them too." },
];

const faqs = [
  {
    question: "How long does it run?",
    answer: "It is planned for three months, paid monthly. At the end you look at the reports and decide whether to carry on.",
  },
  {
    question: "Do sponsors influence the product or the guides?",
    answer:
      "No. Sponsored places are labelled, and guides stay ordered by what helps the reader. Sponsoring buys visibility, not a recommendation.",
  },
  {
    question: "Is it exclusive?",
    answer: "No. Two companies in the same field can both sponsor. There are three founding places in total.",
  },
  {
    question: "How do I pay?",
    answer: (
      <>
        Through <a href={SPONSORS_URL}>GitHub Sponsors</a>. If your company needs another way, <a href={CONTACT_URL}>write to me</a>.
      </>
    ),
  },
  {
    question: "Where does the money go?",
    answer: "Into maintenance time. I'm Florian, I build Openinary on my own alongside client work.",
  },
];

export default async function SponsorsPage() {
  const { github, selfHosted } = await getTransparency();
  const stats = [
    { label: "Servers running, last 30 days", value: selfHosted?.active30d },
    { label: "Running for over 90 days", value: selfHosted?.longRunning },
    { label: "Servers installed", value: selfHosted?.installs },
    { label: "GitHub stars", value: github?.stars },
  ];

  return (
    <SiteShell>
      <PageHero
        title="Reach people who run their own servers."
        lede="Openinary is an open source media server. The people who install it choose a host and a storage provider. Three founding sponsors can be in front of them."
        location="sponsors_hero"
        note="$100 a month, three places"
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={SPONSORS_URL} data-track-event="sponsor_clicked" data-track-prop-location="sponsors_hero">
              Sponsor on GitHub
            </ButtonLink>
            <ButtonLink href={CONTACT_URL} variant="secondary" data-track-event="email_clicked" data-track-prop-location="sponsors_hero">
              Ask a question
            </ButtonLink>
          </div>
        }
      />

      <Container className="pt-[120px]">
        <SplitHeading title="Who you reach." aside="Live figures. Servers with telemetry off aren't counted, so the real number is higher." />
        <dl className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(({ label, value }) => (
            <div key={label} className="flex flex-col-reverse justify-end rounded-lg bg-tile p-4 md:p-5">
              <dt className="mt-2 text-[12px] text-ink-10">{label}</dt>
              <dd className="text-[28px] leading-8 tracking-[-0.04em] text-ink-12 tabular-nums md:text-[32px] md:leading-9">
                {value === undefined ? "n/a" : number.format(value)}
              </dd>
            </div>
          ))}
        </dl>
      </Container>

      <Container className="pt-[120px]">
        <SplitHeading title="What you get." />
        <div className="mt-8 grid gap-3 md:grid-cols-2">
          {included.map((item) => (
            <InfoTile key={item.title} {...item} />
          ))}
        </div>
      </Container>

      <FaqBlock title="Before you sponsor." faqs={faqs} ask={<a href={CONTACT_URL} className="eyebrow-link mt-4">Write to me</a>} />
    </SiteShell>
  );
}
