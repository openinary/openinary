import Link from "next/link";
import { Menu } from "lucide-react";

import { GitHubMark } from "@/components/site/header";
import { Mark } from "@/components/site/mark";
import { SponsorLogos } from "@/components/site/sponsor-logos";
import { ThemeSwitch } from "@/components/site/theme-switch";
import { Container, focusRing } from "@/components/site/ui";
import { WindBackdrop } from "@/components/site/wind";
import { APP_URL, DOCS_URL, REPO_URL, legalLinks } from "@openinary/site";
import { cn } from "@/lib/utils";
import { links, menu as defaultMenu } from "./links";

const out = { target: "_blank", rel: "noopener noreferrer" };
const quiet = "text-ink-11 transition-colors duration-150 hover:text-ink-12";

type Nav = { menu: { href: string; label: string }[] };

function Brand() {
  return (
    <Link href={links.home} aria-label="Openinary home" className={cn("inline-flex items-center gap-[9px] rounded-md text-ink-12", focusRing)}>
      <Mark className="size-5 shrink-0" />
      <span className="font-display text-[19px] leading-[22px] font-semibold tracking-[-0.03em]">Openinary</span>
    </Link>
  );
}

/** In the header of every version, whatever its menu. The footer has its own link. */
const sponsors = { href: "/sponsors", label: "Sponsors" };

function Header({ menu: pages, location }: Nav & { location: string }) {
  const menu = [...pages, sponsors];
  return (
    <header className="sticky top-0 z-30 border-b-[0.5px] border-hair bg-page/80 backdrop-blur-md">
      <nav aria-label="Main" className="shell flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-9">
          <Brand />
          <ul className="hidden items-center gap-1 lg:flex">
            {menu.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={cn("flex h-8 items-center rounded-lg px-2.5 text-[13px] font-medium", quiet, focusRing)}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-4">
          <Link href={REPO_URL} {...out} aria-label="Openinary on GitHub" className={cn("hidden sm:block", quiet, focusRing)}>
            <GitHubMark className="size-[17px]" />
          </Link>
          <Link href={APP_URL} {...out} className={cn("hidden text-[13px] font-medium lg:block", quiet)}>
            Sign in
          </Link>
          <Link href={APP_URL} {...out} data-track-event="cloud_cta_clicked" data-track-prop-location={location} className="btn btn-sm btn-primary">
            Start for free
          </Link>
          <details className="group relative lg:hidden">
            <summary aria-label="Menu" className="btn btn-sm btn-secondary w-8 list-none px-0 [&::-webkit-details-marker]:hidden">
              <Menu aria-hidden className="size-[18px]" />
            </summary>
            <ul className="absolute top-11 right-0 w-56 rounded-[14px] bg-panel p-2 shadow-menu">
              {[...menu.filter((l) => l.href !== DOCS_URL), { href: DOCS_URL, label: "Docs" }, { href: APP_URL, label: "Sign in" }].map((l) => (
                <li key={l.label}>
                  {/* A plain anchor: a full load closes the menu without any state. */}
                  <a href={l.href} className="flex h-11 items-center rounded-lg px-3 text-[15px] font-medium text-ink-12 active:bg-control-hover">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </nav>
    </header>
  );
}

const columns = (menu: Nav["menu"]) => [
  { title: "Product", items: [...menu, { href: "/changelog", label: "Changelog" }] },
  {
    title: "Resources",
    items: [
      { href: DOCS_URL, label: "Docs" },
      { href: `${DOCS_URL}/migrate-from-cloudinary`, label: "Migrate from Cloudinary" },
      { href: links.converter, label: "URL converter" },
      { href: "/security", label: "Security" },
    ],
  },
  {
    title: "Company",
    items: [
      { href: REPO_URL, label: "GitHub" },
      { href: "/open-source", label: "Open source" },
      sponsors,
      { href: "/status", label: "Status" },
      { href: "mailto:hello@openinary.dev", label: "Contact" },
    ],
  },
];

function Footer({ menu }: Nav) {
  return (
    <footer className="mt-[120px] border-t-[0.5px] border-hair">
      <Container className="flex flex-col gap-12 pt-16 pb-12 lg:flex-row lg:justify-between">
        <div className="flex flex-col items-start gap-4">
          <Brand />
          <p className="max-w-[300px] text-[14px] leading-[22px] text-ink-10">
            Open-source images and video for the web, from the bucket you own.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-20 gap-y-10 sm:grid-cols-3">
          {columns(menu).map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className="text-[14px] leading-5 font-medium">{col.title}</h2>
              <ul className="mt-5 flex flex-col gap-3">
                {col.items.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href} className={cn("text-[14px] leading-5", quiet)}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </Container>
      <Container>
        <SponsorLogos className="pb-12" />
      </Container>
      <Container className="flex flex-wrap items-center justify-between gap-4 border-t-[0.5px] border-hair py-6 text-[12px] text-ink-10">
        <span>© {new Date().getFullYear()} Openinary. Open source under AGPL-3.0.</span>
        <div className="flex items-center gap-4">
          {legalLinks.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-ink-12">
              {l.label}
            </Link>
          ))}
          <ThemeSwitch />
        </div>
      </Container>
    </footer>
  );
}

export function Shell({ menu = defaultMenu, location = "home2_header", backdrop = true, children }: Partial<Nav> & { location?: string; backdrop?: boolean; children: React.ReactNode }) {
  return (
    <div className="relative isolate">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-[13px]">
        Skip to content
      </a>
      <div className="absolute inset-0 -z-10 overflow-hidden">
        {backdrop ? <WindBackdrop /> : null}
      </div>
      <Header menu={menu} location={location} />
      <main id="main">{children}</main>
      <Footer menu={menu} />
    </div>
  );
}
