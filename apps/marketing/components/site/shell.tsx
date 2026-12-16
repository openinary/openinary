import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { InstallWell } from "@/components/site/install-well";
import { WindBackdrop } from "@/components/site/wind";

import { Brand, GitHubMark, SiteHeader } from "@/components/site/header";
import { footerColumns, legalLinks } from "@/components/site/nav";
import { SponsorLogos } from "@/components/site/sponsor-logos";
import { StatusPill } from "@/components/site/status-pill";
import { ThemeSwitch } from "@/components/site/theme-switch";
import { Container, H1, H2, Sky, StartButtons, focusRing, type SkyTone } from "@/components/site/ui";
import { REPO_URL } from "@openinary/site";
import { cn } from "@/lib/utils";
import { StartLabel } from "@/components/site/signed-in";

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate overflow-x-clip">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-[13px]"
      >
        Skip to content
      </a>
      <WindBackdrop />
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
    </div>
  );
}

/**
 * Page opener on the sky: the title on the left, a sentence on the right,
 * buttons under the title. `center` stacks them in the middle.
 */
export function PageHero({
  title,
  lede,
  location,
  secondary,
  note,
  eyebrow,
  actions,
  center,
  shot,
  children,
}: {
  title: React.ReactNode;
  lede: React.ReactNode;
  location: string;
  secondary?: { href: string; label: string; event?: string };
  note?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  center?: boolean;
  /**
   * Something meant to sit on the sky follows (a product shot, plan cards).
   * Without it the hero is tall enough for the page to start below the haze.
   */
  shot?: boolean;
  /** Under the buttons, e.g. a tab switch. */
  children?: React.ReactNode;
}) {
  const buttons = (
    <div className={cn("mt-8 flex flex-wrap items-center gap-x-4 gap-y-3", center && "justify-center")}>
      {actions ?? <StartButtons location={location} secondary={secondary} />}
      {note ? <div className="text-[13px] leading-5 text-soft">{note}</div> : null}
    </div>
  );
  if (center) {
    return (
      <Container className={cn("flex flex-col items-center pt-16 text-center md:pt-[90px]", !shot && "hero-compact min-h-[320px]")}>
        {eyebrow ? <div className="mb-5 text-[13px] text-lede">{eyebrow}</div> : null}
        <H1 className="max-w-[820px]">{title}</H1>
        <p className="mt-5 max-w-[460px] text-[16px] leading-[26px] tracking-[-0.01em] text-pretty text-lede">{lede}</p>
        {buttons}
        {children}
      </Container>
    );
  }
  return (
    <Container className={cn("pt-20 md:pt-[90px]", !shot && "hero-compact min-h-[320px]")}>
      {eyebrow ? <div className="mb-5 text-[13px] text-lede">{eyebrow}</div> : null}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
        <H1 className="min-w-0">{title}</H1>
        <p className="max-w-[420px] text-[16px] leading-[26px] tracking-[-0.01em] text-pretty text-lede lg:pb-1.5">
          {lede}
        </p>
      </div>
      {buttons}
      {children}
    </Container>
  );
}

/** The page's main shot, on a lit stage. */
export function SkyStage({
  tone = "dawn",
  children,
  className,
}: {
  tone?: SkyTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Container className="mt-16 md:mt-[100px]">
      <Sky tone={tone} className={cn("rounded-2xl px-4 pt-10 pb-10 md:px-16 md:pt-14", className)}>
        {children}
      </Sky>
    </Container>
  );
}

/** Heading on the left, a sentence and a link on the right, sitting on its baseline. */
export function SplitHeading({
  title,
  muted,
  aside,
  children,
  className,
}: {
  title: React.ReactNode;
  muted?: React.ReactNode;
  aside?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-12", className)}>
      <H2>
        {title}
        {muted ? (
          <>
            <br className="max-md:hidden" /> {muted}
          </>
        ) : null}
      </H2>
      {aside || children ? (
        <div className="flex max-w-[430px] flex-col items-start gap-3.5 md:pb-1">
          {aside ? <p className="text-[16px] leading-[26px] tracking-[-0.01em] text-ink-muted">{aside}</p> : null}
          {children}
        </div>
      ) : null}
    </div>
  );
}

export type Faq = { question: string; answer: React.ReactNode };

/** The heading and a way to ask on the left, the questions on the right. */
export function FaqBlock({
  title,
  intro,
  faqs,
  ask,
}: {
  title: React.ReactNode;
  intro?: React.ReactNode;
  faqs: Faq[];
  /** Replaces "Ask on GitHub" under the title. */
  ask?: React.ReactNode;
}) {
  return (
    <section className="mt-[120px]">
      <Container className="flex flex-col gap-12 lg:flex-row lg:gap-20">
        <div className="shrink-0 lg:w-[400px]">
          <H2>{title}</H2>
          {intro ? <p className="mt-4 max-w-[360px] text-[16px] leading-[26px] tracking-[-0.01em] text-ink-muted">{intro}</p> : null}
          {ask ?? (
            <Link
              href={`${REPO_URL}/discussions`}
              target="_blank"
              rel="noopener noreferrer"
              className="eyebrow-link mt-4"
              data-track-event="github_discussions_clicked"
              data-track-prop-location="faq"
            >
              Ask on GitHub
              <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          )}
        </div>
        <div className="flex-1 border-t-[0.5px] border-hair">
          {faqs.map(({ question, answer }, i) => (
            <details key={question} name="faq" open={i === 0} className="faq group border-b-[0.5px] border-hair">
              <summary
                className={cn(
                  "flex cursor-pointer list-none items-center justify-between gap-6 rounded-sm py-[22px] text-[17px] leading-[26px] font-medium tracking-[-0.015em] text-ink-11 transition-colors duration-150 group-open:text-ink-12 hover:text-ink-12 [&::-webkit-details-marker]:hidden",
                  focusRing,
                )}
              >
                <h3>{question}</h3>
                <span aria-hidden className="relative size-4 shrink-0">
                  <span className="absolute top-1/2 left-[3.5px] h-[1.5px] w-[9px] -translate-y-1/2 rounded-full bg-current" />
                  <span className="absolute top-[3.5px] left-1/2 h-[9px] w-[1.5px] -translate-x-1/2 rounded-full bg-current transition-transform duration-300 ease-(--ease-out) group-open:scale-y-0" />
                </span>
              </summary>
              <div className="max-w-[560px] pb-[22px] text-[15px] leading-6 tracking-[-0.01em] text-ink-10 [&_a]:text-ink-12 [&_a]:underline [&_a]:decoration-ink-6 [&_a]:underline-offset-4 [&_code]:font-mono [&_code]:text-[13px] [&_code]:text-ink-12">
                {answer}
              </div>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

/** The closing block, centred over the footer's sky. */
export function FinalCta({
  location,
  title = "Try it on your own images.",
  body = "Free plan, no card required.",
  secondary,
  install = true,
}: {
  location: string;
  title?: string;
  body?: string;
  /** Replaces "Read the docs" next to Start for free. */
  secondary?: React.ReactNode;
  /** The self-host command under the buttons; off where nobody self-hosts. */
  install?: boolean;
}) {
  return (
    <section className="final-cta mt-[120px] border-t-[0.5px] border-hair">
      <Container className="flex flex-col items-center pt-20 text-center">
        <h2 className="text-[36px] leading-[40px] font-medium tracking-[-0.035em] text-balance md:text-[48px] md:leading-[52px]">
          {title}
        </h2>
        <p className="mt-4 max-w-[440px] text-[16px] leading-[26px] tracking-[-0.01em] text-pretty text-ink-muted">{body}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Link
            href="https://app.openinary.dev"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
            data-track-event="cloud_cta_clicked"
            data-track-prop-location={location}
          >
            <StartLabel />
          </Link>
          {secondary ?? (
            <Link href="/docs" className="btn btn-secondary" data-track-event="docs_clicked" data-track-prop-location={location}>
              Read the docs
            </Link>
          )}
        </div>
        {install ? <InstallWell className="mt-5" /> : null}
      </Container>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="relative isolate overflow-hidden border-t-[0.5px] border-hair [.final-cta+&]:border-t-0 [main:has(.final-cta)+&]:border-t-0">
      <Container className="pt-24 pb-16 [main:has(.final-cta)+footer_&]:pt-28">
        <div className="flex flex-col gap-12 lg:flex-row lg:justify-between">
          <div className="flex flex-col items-start gap-4">
            <Brand />
            <p className="max-w-[300px] text-[14px] leading-[22px] tracking-[-0.005em] text-ink-10">
              Open-source media for the web: upload, transform and deliver images and video from the bucket you own.
            </p>
            <ul className="mt-1 flex items-center gap-2">
              <li>
                <Link
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Openinary on GitHub"
                  className="btn btn-sm btn-secondary"
                >
                  <GitHubMark className="size-[15px]" />
                  GitHub
                </Link>
              </li>
              <li className="pl-2">
                <StatusPill />
              </li>
            </ul>
          </div>
          <div className="grid grid-cols-2 gap-x-16 gap-y-10 sm:grid-cols-4">
            {footerColumns.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <h3 className="text-[14px] leading-5 font-medium">{col.title}</h3>
                <ul className="mt-[26px] flex flex-col gap-3">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        {...(/^https?:/.test(l.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                        className="text-[14px] leading-5 text-ink-10 transition-colors duration-150 hover:text-ink-12"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <SponsorLogos className="mt-16" />
        <div className="mt-16 flex flex-col gap-4 border-t-[0.5px] border-hair pt-6 text-[12px] leading-4 text-ink-9 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} Openinary. Open source under AGPL-3.0.</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {legalLinks.map((l) => (
              <Link key={l.href} href={l.href} className="transition-colors hover:text-ink-12">
                {l.label}
              </Link>
            ))}
            <ThemeSwitch />
          </div>
        </div>
      </Container>
    </footer>
  );
}
