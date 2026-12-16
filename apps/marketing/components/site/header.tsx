"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, ChevronDown, Heart, Menu, Star, Tag, X } from "lucide-react";

import { Mark } from "@/components/site/mark";
import {
  headerLinks,
  productMenu,
  resourcesMenu,
  solutionsMenu,
  type NavItem,
} from "@/components/site/nav";
import { focusRing } from "@/components/site/ui";
import { APP_URL, GITHUB_MARK_PATH, REPO, REPO_URL } from "@openinary/site";
import { lenis } from "@/components/site/smooth-scroll";
import { useGitHubStars } from "@/hooks/use-github-stars";
import { SIGN_OUT_URL, useSignedIn } from "@/components/site/signed-in";
import { cn } from "@/lib/utils";

type MenuSection = { label: string; items: NavItem[] };

const menus = [
  { label: "Product", items: productMenu },
  { label: "Solutions", items: solutionsMenu },
  { label: "Resources", items: resourcesMenu, aside: true },
];

const navText = "text-[13px] leading-5 font-medium tracking-[-0.01em] text-ink-11 transition-colors duration-150 hover:text-ink-12";

function formatStars(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n);
}

/** Logo and wordmark, as in the footer. */
export function Brand({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Openinary home"
      data-track-event="logo_clicked"
      data-track-prop-location="header"
      className={cn("inline-flex items-center gap-[9px] rounded-md text-ink-12", focusRing, className)}
    >
      <Mark className="size-5 shrink-0" />
      <span className="font-display text-[19px] leading-[22px] font-semibold tracking-[-0.03em]">Openinary</span>
    </Link>
  );
}

const noSubscribe = () => () => {};

/** One dismissible line above the nav. Hidden on the server, so it never flashes away. */
export function Announcement() {
  const dismissed = useSyncExternalStore(noSubscribe, () => localStorage.getItem("announce:sponsors") === "1", () => true);
  const [closed, setClosed] = useState(false);
  if (dismissed || closed) return null;
  return (
    <div className="relative z-30 text-ink-12">
      <Link
        href="/sponsors"
        data-track-event="sponsors_clicked"
        data-track-prop-location="announcement"
        className="group flex min-h-10 items-center justify-center gap-x-3 px-14 py-2 text-[14px] leading-5 tracking-[-0.01em] transition-colors duration-150 hover:bg-ink-4"
      >
        <span className="text-center text-pretty text-ink-11">
          <strong className="font-semibold text-ink-12">Openinary is now open to sponsors.</strong>{" "}
          <span className="max-md:hidden">All the figures are public, so you can see who you would reach.</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 font-medium max-sm:hidden">
          Learn more
          <ArrowRight aria-hidden className="size-3.5 transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      </Link>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => {
          localStorage.setItem("announce:sponsors", "1");
          setClosed(true);
        }}
        className="absolute top-1/2 right-3 grid size-7 -translate-y-1/2 place-items-center rounded-md text-ink-10 transition-colors duration-150 hover:bg-ink-4 hover:text-ink-12 sm:right-5"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState<string | null>(null);
  // The nav sticks to the top. Over the first 64px of scroll under it, --bar
  // goes from 0 to 1 with the scroll itself (so it follows Lenis frame by
  // frame): the bar shrinks from 72 to 56px and its backdrop fades in.
  // The sentinel marks where the nav starts sticking.
  const sentinel = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mark = sentinel.current;
    const bar = barRef.current;
    if (!mark || !bar) return;
    const update = () => {
      const passed = -mark.getBoundingClientRect().top;
      bar.style.setProperty("--bar", String(Math.min(1, Math.max(0, passed / 64))));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const burger = useBurger(navRef, menus, "/pricing");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wrapRef = useRef<HTMLDivElement>(null);
  // One box for every menu: it slides under the open trigger and takes the
  // size of its content; `moving` is off when it opens from closed, so it
  // appears in place instead of sliding from wherever it was last.
  const [box, setBox] = useState<{ left: number; width: number; height: number; moving: boolean; label: string } | null>(null);
  const lastOpen = useRef<string | null>(null);
  useLayoutEffect(() => {
    const prev = lastOpen.current;
    lastOpen.current = open;
    if (!open) return;
    const wrap = wrapRef.current;
    const trigger = wrap?.querySelector<HTMLElement>(`[data-menu="${open}"]`);
    const panel = wrap?.querySelector<HTMLElement>(`[data-panel="${open}"]`);
    if (!wrap || !trigger || !panel) return;
    setBox({
      left: trigger.getBoundingClientRect().left - wrap.getBoundingClientRect().left,
      width: panel.offsetWidth,
      height: panel.offsetHeight,
      moving: prev !== null,
      label: open,
    });
  }, [open]);
  const starCount = useGitHubStars();
  // Signed in to Cloud: "Sign in" becomes "Log out", "Start for free" opens the dashboard.
  const signedIn = useSignedIn();

  // A new page closes whatever was open on the last one.
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(null);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const onDown = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  // Hover intent: a short wait before the first menu opens or the last one
  // closes, none when the pointer goes from one menu to the next.
  const hoverTo = (label: string | null) => {
    clearTimeout(timer.current);
    if (label && open) return setOpen(label);
    timer.current = setTimeout(() => setOpen(label), label ? 90 : 120);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const stars = starCount ? formatStars(starCount) : null;

  return (
    <>
      <Announcement />
      <div ref={sentinel} aria-hidden className="h-px -mb-px" />
      <div
        ref={barRef}
        // Keeps its 72px in the flow so the page never shifts; only the bar
        // drawn inside shrinks.
        className="pointer-events-none sticky top-0 z-30 h-[72px]"
      >
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[calc(72px-16px*var(--bar,0))] bg-page/80 opacity-(--bar,0) shadow-[0_0.5px_0_var(--hair)] backdrop-blur-md"
        />
        <nav
          ref={navRef}
          aria-label="Main"
          className="shell pointer-events-auto relative flex h-[calc(72px-16px*var(--bar,0))] items-center justify-between"
          onMouseLeave={() => hoverTo(null)}
        >
          <div className="flex items-center gap-[42px]">
            <Brand />
            <div ref={wrapRef} className="relative hidden lg:block">
              <ul className="flex items-center gap-3">
                {menus.map((menu) => (
                  <li key={menu.label} data-menu={menu.label} onPointerEnter={() => hoverTo(menu.label)}>
                    <button
                      type="button"
                      aria-expanded={open === menu.label}
                      aria-haspopup="true"
                      onClick={() => {
                        clearTimeout(timer.current);
                        setOpen(open === menu.label ? null : menu.label);
                      }}
                      className={cn(
                        navText,
                        "group flex h-8 items-center gap-[5px] rounded-lg pr-2 pl-2.5 transition-[color] aria-expanded:bg-panel aria-expanded:text-ink-12 aria-expanded:shadow-[inset_0_0_0_0.5px_var(--line),0_1px_2px_var(--raised-drop)]",
                        focusRing,
                      )}
                    >
                      {menu.label}
                      <ChevronDown
                        aria-hidden
                        className="size-3 opacity-50 transition-[rotate,opacity] duration-200 ease-(--ease-out) group-aria-expanded:rotate-180 group-aria-expanded:opacity-80"
                      />
                    </button>
                  </li>
                ))}
                {headerLinks.map((l) => (
                  <li key={l.href} onPointerEnter={() => { clearTimeout(timer.current); setOpen(null); }}>
                    <Link href={l.href} className={cn(navText, "flex h-8 items-center rounded-lg px-2.5", focusRing)}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <div
                data-state={open && box ? "open" : "closed"}
                style={
                  box
                    ? {
                        translate: `${box.left}px 0`,
                        ...(open && box.moving ? { transition: "opacity 150ms var(--ease-out), scale 150ms var(--ease-out), visibility 0s, translate 240ms var(--ease-out)" } : {}),
                      }
                    : undefined
                }
                className="menu-pop absolute top-full left-0 pt-2.5"
              >
                <div
                  style={box ? { width: box.width, height: box.height } : undefined}
                  className={cn(
                    "relative overflow-hidden rounded-[14px] border-[0.5px] border-line bg-panel shadow-[0_1px_2px_var(--raised-drop),0_12px_28px_-8px_rgb(0_0_0/0.28)]",
                    box?.moving && "transition-[width,height] duration-240 ease-(--ease-out)",
                  )}
                >
                  {menus.map((menu) => {
                    // While the box fades out, the last menu stays in it.
                    const here = box?.label === menu.label;
                    // Menus left of the open one wait off to the left, the others
                    // to the right: going right, content slides in from the right.
                    const shift = here || !box ? 0 : (menus.findIndex((m) => m.label === menu.label) < menus.findIndex((m) => m.label === box.label) ? -1 : 1) * 24;
                    return (
                      <div
                        key={menu.label}
                        data-panel={menu.label}
                        inert={!here}
                        aria-hidden={!here}
                        style={{ translate: `${shift}px 0` }}
                        className={cn(
                          "absolute top-0 left-0 w-max",
                          here ? "opacity-100" : "pointer-events-none opacity-0",
                          box?.moving && "transition-[opacity,translate] duration-240 ease-(--ease-out)",
                        )}
                      >
                        <Panel items={menu.items} aside={menu.aside ? <RepoCard stars={stars} /> : null} />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-track-event="github_star_clicked"
              data-track-prop-location="header"
              className={cn(navText, "hidden h-8 items-center gap-1.5 rounded-md px-2.5 tabular-nums sm:flex", focusRing)}
            >
              <GitHubMark className="size-[15px]" />
              {stars ?? "GitHub"}
            </Link>
            <Link
              href={signedIn ? SIGN_OUT_URL : APP_URL}
              {...(signedIn ? {} : { target: "_blank", rel: "noopener noreferrer" })}
              data-track-event={signedIn ? "log_out_clicked" : "sign_in_clicked"}
              data-track-prop-location="header"
              // Log out reads like a quiet nav link (Pricing, Sponsors); Sign in stays bright.
              className={cn(
                "hidden text-[13px] leading-5 font-medium tracking-[-0.01em] whitespace-nowrap lg:block",
                signedIn ? "text-ink-11 transition-colors duration-150 hover:text-ink-12" : "text-ink-12",
              )}
            >
              {signedIn ? "Log out" : "Sign in"}
            </Link>
            <div className="flex items-center gap-2">
              <Link
                href={APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-track-event={signedIn ? "dashboard_clicked" : "cloud_cta_clicked"}
                data-track-prop-location="header"
                className="btn btn-sm btn-primary"
              >
                {signedIn ? "Open dashboard" : "Start for free"}
              </Link>
              {burger.button}
            </div>
          </div>
        </nav>
      </div>

      {burger.menu}
    </>
  );
}

/** A menu's panel: two columns of items, and on Resources a card for the repo. */
function Panel({ items, aside }: { items: NavItem[]; aside: React.ReactNode }) {
  return (
    <div>
      <div className="flex w-max gap-2 p-2">
        <ul className="grid w-[512px] grid-cols-2 content-start gap-x-1 gap-y-0.5">
          {items.map((item) => (
            <li key={item.href}>
              <MenuLink item={item} />
            </li>
          ))}
        </ul>
        {aside}
      </div>
    </div>
  );
}

function MenuLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  const ext = item.href.startsWith("http");
  return (
    <Link
      href={item.href}
      {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn("group/item flex items-center gap-3 rounded-lg p-2.5 transition-colors duration-150 hover:bg-control-hover focus-visible:bg-control-hover", focusRing)}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-lg border-[0.5px] border-line bg-chip text-ink-11 transition-colors duration-150 group-hover/item:bg-ink-3">
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-col gap-px">
        <span className="text-[13px] leading-5 font-medium tracking-[-0.01em] text-ink-12">{item.label}</span>
        <span className="text-[12px] leading-4 tracking-[-0.01em] text-ink-10 transition-colors duration-150 group-hover/item:text-ink-11">
          {item.description}
        </span>
      </span>
    </Link>
  );
}

function RepoCard({ stars }: { stars: string | null }) {
  return (
    <div className="flex w-[208px] shrink-0 flex-col self-start rounded-[10px] bg-well p-3.5 shadow-[inset_0_0_0_0.5px_var(--line),inset_0_1px_3px_var(--raised-drop)]">
      <p className="flex items-center gap-2 font-mono text-[12px] leading-4 font-medium text-ink-12">
        <GitHubMark className="size-[18px]" />
        {REPO}
      </p>
      {stars ? (
        <p className="mt-3 flex items-center gap-1.5 text-[12px] leading-4 text-ink-11 tabular-nums">
          <Star aria-hidden className="size-3.5 fill-current" />
          {stars} stars
        </p>
      ) : null}
      <p className="mt-2.5 text-[12px] leading-4 tracking-[-0.005em] text-ink-10">
        Open source under AGPL-3.0. Read the code or send a fix.
      </p>
      <Link href={REPO_URL} target="_blank" rel="noopener noreferrer" className="eyebrow-link mt-3.5 text-[12px] leading-4">
        View on GitHub
        <ArrowRight aria-hidden className="size-3" />
      </Link>
    </div>
  );
}

/**
 * The burger button and the full-screen menu it opens, for every version's
 * header. The menu goes outside the bar: a blurred bar would trap it.
 */
export function useBurger(nav: React.RefObject<HTMLElement | null>, sections: MenuSection[], pricing: string) {
  // The open menu starts where the nav is (under the announcement when there
  // is one), so its logo and close button land on the nav's own.
  const [mobile, setMobile] = useState(false);
  const [menuBox, setMenuBox] = useState({ top: 0, height: 72 });
  const signedIn = useSignedIn();
  const pathname = usePathname();
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setMobile(false);
  }

  // The open mobile menu covers the page: lock the page behind it.
  useEffect(() => {
    if (!mobile) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    lenis?.stop();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobile(false);
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setMobile(false);
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      root.style.overflow = "";
      lenis?.start();
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [mobile]);

  return {
    button: (
      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={mobile}
        onClick={() => {
          const r = nav.current?.getBoundingClientRect();
          setMenuBox({ top: Math.max(0, r?.top ?? 0), height: r?.height ?? 72 });
          setMobile(true);
        }}
        className="btn btn-sm btn-secondary w-8 px-0 lg:hidden"
      >
        <Menu className="size-[18px]" />
      </button>
    ),
    menu: (
      <MobileMenu
        open={mobile}
        top={menuBox.top}
        rowHeight={menuBox.height}
        signedIn={signedIn}
        sections={sections}
        pricing={pricing}
        onClose={() => setMobile(false)}
      />
    ),
  };
}

/** Always mounted, so it fades in and out; hidden and inert while closed. */
function MobileMenu({
  open,
  top,
  rowHeight,
  signedIn,
  sections,
  pricing,
  onClose,
}: {
  open: boolean;
  top: number;
  /** The nav's height when it opened (72px, or less once shrunk): the menu's top row matches it. */
  rowHeight: number;
  signedIn: boolean;
  sections: MenuSection[];
  pricing: string;
  onClose: () => void;
}) {
  return (
    // Any link tap closes it, including same-page hash links.
    <div
      data-lenis-prevent
      onClick={(e) => (e.target as Element).closest("a") && onClose()}
      style={{ top }}
      inert={!open}
      aria-hidden={!open}
      className={cn(
        "fixed inset-x-0 bottom-0 z-[100] flex flex-col bg-page transition-[opacity,visibility] duration-[280ms] ease-[cubic-bezier(0.45,0,0.25,1)] motion-reduce:transition-none lg:hidden",
        open ? "visible opacity-100" : "invisible opacity-0",
      )}
    >
      <div style={{ height: rowHeight }} className="shell flex shrink-0 items-center justify-between">
        <Brand />
        <button type="button" aria-label="Close menu" onClick={onClose} className="btn btn-sm btn-secondary w-8 px-0">
          <X className="size-[18px]" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t-[0.5px] border-hair [mask-image:linear-gradient(to_bottom,#000_calc(100%-40px),transparent)]">
        <div className="shell flex flex-col gap-6 pt-5 pb-10">
          {sections.map((menu) => (
            <section key={menu.label}>
              <h2 className="px-1 text-[11px] leading-4 font-medium tracking-[0.06em] text-ink-9 uppercase">{menu.label}</h2>
              <ul className="mt-2 divide-y-[0.5px] divide-line overflow-hidden rounded-[14px] bg-surface shadow-[inset_0_0_0_0.5px_var(--line)]">
                {menu.items.map((item) => (
                  <li key={item.href}>
                    <MobileLink href={item.href} icon={<item.icon className="size-4" />} label={item.label} description={item.description} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <ul className="grid grid-cols-3 gap-2">
            {[
              { href: pricing, label: "Pricing", icon: <Tag className="size-4" /> },
              { href: "/sponsors", label: "Sponsors", icon: <Heart className="size-4" /> },
              { href: REPO_URL, label: "Open source", icon: <GitHubMark className="size-4" /> },
            ].map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="flex h-full flex-col items-center gap-2 rounded-[14px] bg-surface px-2 py-3.5 text-[13px] leading-4 font-medium text-ink-12 shadow-[inset_0_0_0_0.5px_var(--line)] transition-colors duration-150 active:bg-control-hover"
                >
                  <span className="text-ink-11">{l.icon}</span>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="shell grid shrink-0 grid-cols-2 gap-3 pt-3 pb-[max(20px,env(safe-area-inset-bottom))]">
        <Link href={signedIn ? SIGN_OUT_URL : APP_URL} className="btn btn-secondary h-11 text-[15px]">
          {signedIn ? "Log out" : "Sign in"}
        </Link>
        <Link href={APP_URL} className="btn btn-primary h-11 text-[15px]">
          {signedIn ? "Open dashboard" : "Start for free"}
        </Link>
      </div>
    </div>
  );
}

/** A row of the open mobile menu: the item's icon, its name and its line. */
function MobileLink({ href, icon, label, description }: { href: string; icon: React.ReactNode; label: string; description: string }) {
  return (
    <Link
      href={href}
      {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="flex items-center gap-3 px-3 py-3 transition-colors duration-150 active:bg-control-hover"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border-[0.5px] border-line bg-chip text-ink-11">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] leading-5 font-medium tracking-[-0.01em] text-ink-12">{label}</span>
        <span className="truncate text-[13px] leading-[18px] text-ink-10">{description}</span>
      </span>
    </Link>
  );
}

export function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={cn("size-4 shrink-0", className)}>
      <path d={GITHUB_MARK_PATH} />
    </svg>
  );
}
