import Link from "next/link";

import { SponsorLogos } from "@/components/site/sponsor-logos";
import { ThemeSwitch } from "@/components/site/theme-switch";
import { Container } from "@/components/site/ui";
import { WindBackdrop } from "@/components/site/wind";
import { DOCS_URL, REPO_URL, legalLinks } from "@openinary/site";
import { cn } from "@/lib/utils";
import { Brand, Header, type Nav } from "./header";
import { links, menu as defaultMenu, quiet, sponsors } from "./links";

/** Docs has its place under Resources, so the menu's own is left out. */
const columns = (menu: Nav["menu"]) => [
  { title: "Product", items: [...menu.filter((l) => l.label !== "Docs"), { href: "/changelog", label: "Changelog" }] },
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
