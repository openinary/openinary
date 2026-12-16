import type { Metadata } from "next";

import { FaqBlock, PageHero, SiteShell, SplitHeading } from "@/components/site/shell";
import { SponsorForm } from "@/components/site/sponsor-form";
import { SponsorLink } from "@/components/site/sponsor-logos";
import { ButtonLink, Container, H2, InfoTile } from "@/components/site/ui";
import { canCheckout, getSponsors, MAX_LOGO_BYTES, SPONSOR_PLACES, SPONSOR_PRICE } from "@/lib/sponsors";
import { getTransparency } from "@/lib/transparency";

export const metadata: Metadata = {
  title: "Sponsors | Openinary",
  description: `Put your product in front of developers who run their own media server. $${SPONSOR_PRICE} a month, live as soon as you pay.`,
  alternates: { canonical: "/sponsors" },
};

// Who sponsors, how many places are left, and the figures from /transparency.
export const dynamic = "force-dynamic";

const CONTACT_URL = `mailto:hello@openinary.dev?subject=${encodeURIComponent("Sponsoring Openinary")}`;

const number = new Intl.NumberFormat("en-US");

const included = [
  { title: "Every page of the docs", body: "Your logo and name next to the guides, where people set up their server and their storage." },
  { title: "Every page of openinary.dev", body: "Your logo in the footer, with a link to your site." },
  { title: "The GitHub README", body: "Your logo on the repository. The image links to this page." },
  { title: "This page", body: "Your logo, your tagline and your link, at the top." },
];

const faqs = [
  {
    question: "When does my logo go live?",
    answer: "On its own, within a few minutes of the payment. GitHub can take a little longer to refresh the README.",
  },
  {
    question: "How do I cancel?",
    answer: (
      <>
        <a href={CONTACT_URL}>Write to me</a>, any time. Your logo stays until the end of the month you paid for.
      </>
    ),
  },
  {
    question: "Who can sponsor?",
    answer:
      "Companies, indie products and open source projects that developers could use. I take down anything misleading, illegal or adult, and refund it.",
  },
  {
    question: "Do sponsors influence the product or the guides?",
    answer: "No. Sponsored places are labelled, and guides stay ordered by what helps the reader.",
  },
  {
    question: "Can I see the clicks?",
    answer: "Yes. Links carry a UTM tag, so they show up in your own analytics, and I send you my count when you ask.",
  },
  {
    question: "Where does the money go?",
    answer: "Into maintenance time. I'm Florian, I build Openinary on my own alongside client work.",
  },
];

export default async function SponsorsPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const [{ github, selfHosted }, sponsors, { paid }] = await Promise.all([getTransparency(), getSponsors(), searchParams]);
  const open = Math.max(0, SPONSOR_PLACES - sponsors.length);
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
        lede="Openinary is an open source media server. Sponsor it and your logo sits next to the docs, on the site and in the README."
        location="sponsors_hero"
        note={`$${SPONSOR_PRICE} a month, ${open} of ${SPONSOR_PLACES} places open`}
        actions={
          <div className="flex flex-wrap gap-2">
            {open > 0 ? <ButtonLink href="#book">Become a sponsor</ButtonLink> : null}
            <ButtonLink href={CONTACT_URL} variant="secondary" data-track-event="email_clicked" data-track-prop-location="sponsors_hero">
              Ask a question
            </ButtonLink>
          </div>
        }
      />

      <Container className="pt-[120px]">
        {paid ? (
          <p role="status" className="mb-8 rounded-lg bg-ok-bg p-4 text-[14px] leading-5 text-ink-12">
            Thank you. Once Stripe confirms the payment, your logo appears here within a few minutes.
          </p>
        ) : null}
        <H2>Sponsors.</H2>
        <ul className="mt-8 grid gap-3 md:grid-cols-3">
          {sponsors.map((s) => (
            <li key={s.id} className="rounded-lg bg-tile p-5">
              <SponsorLink sponsor={s} location="sponsors_page" />
              <p className="mt-3 text-[13px] leading-5 text-ink-10">{s.tagline}</p>
            </li>
          ))}
          {Array.from({ length: open }, (_, i) => (
            <li key={i}>
              <a
                href="#book"
                className="grid h-full min-h-24 place-items-center rounded-lg border border-dashed border-ink-6 p-5 text-[14px] text-ink-10 transition-colors hover:text-ink-12"
              >
                Your logo here
              </a>
            </li>
          ))}
        </ul>
      </Container>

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

      {open > 0 ? (
        <Container id="book" className="scroll-mt-20 pt-[120px]">
          <div className="grid gap-8 lg:grid-cols-2 lg:gap-20">
            <div>
              <H2>Take a place.</H2>
              <p className="mt-4 max-w-[400px] text-[16px] leading-[26px] tracking-[-0.01em] text-ink-muted">
                Fill this in, pay on Stripe, and your logo goes live everywhere on its own.
              </p>
            </div>
            {canCheckout() ? (
              <SponsorForm price={SPONSOR_PRICE} maxLogoBytes={MAX_LOGO_BYTES} />
            ) : (
              <div className="rounded-lg bg-tile p-5 md:p-7">
                <p className="mb-4 text-[14px] leading-5 text-ink-11">Send me your name, link and logo, and I&apos;ll set it up.</p>
                <ButtonLink href={CONTACT_URL}>Write to me</ButtonLink>
              </div>
            )}
          </div>
        </Container>
      ) : null}

      <FaqBlock title="Before you sponsor." faqs={faqs} ask={<a href={CONTACT_URL} className="eyebrow-link mt-4">Write to me</a>} />
    </SiteShell>
  );
}
