"use client";

import Link from "next/link";
import { useRef } from "react";

import { Announcement, GitHubMark, useBurger } from "@/components/site/header";
import { Mark } from "@/components/site/mark";
import { resourcesMenu, withIcons, type NavData } from "@/components/site/nav";
import { focusRing } from "@/components/site/ui";
import { APP_URL, REPO_URL } from "@openinary/site";
import { cn } from "@/lib/utils";
import { links, quiet, sponsors } from "./links";

const out = { target: "_blank", rel: "noopener noreferrer" };

export type Nav = { menu: ({ href: string; label: string } | NavData)[] };

export function Brand() {
  return (
    <Link href={links.home} aria-label="Openinary home" className={cn("inline-flex items-center gap-[9px] rounded-md text-ink-12", focusRing)}>
      <Mark className="size-5 shrink-0" />
      <span className="font-display text-[19px] leading-[22px] font-semibold tracking-[-0.03em]">Openinary</span>
    </Link>
  );
}

export function Header({ menu: pages, location }: Nav & { location: string }) {
  const menu = [...pages, sponsors];
  const nav = useRef<HTMLElement>(null);
  const rows = pages.filter((l): l is NavData => "icon" in l);
  const pricing = pages.find((l) => l.label === "Pricing")?.href ?? "/pricing";
  const burger = useBurger(nav, [{ label: "Product", items: withIcons(rows) }, { label: "Resources", items: resourcesMenu }], pricing);
  return (
    <>
      <Announcement />
      <header className="sticky top-0 z-30 border-b-[0.5px] border-hair bg-page/80 backdrop-blur-md">
        <nav ref={nav} aria-label="Main" className="shell flex h-16 items-center justify-between gap-4">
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
            {burger.button}
          </div>
        </nav>
      </header>
      {burger.menu}
    </>
  );
}
