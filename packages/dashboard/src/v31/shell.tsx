"use client";

/**
 * The shell of the prototype: sidebarApp(), sidebarSettings(), crumbs() and
 * renderApp() / shellNarrow(). Desktop is a three-column grid (sidebar,
 * frame, optional detail panel); tablet and mobile put the frame alone on
 * screen and the sidebar in a drawer.
 */
import { createContext, forwardRef, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useDashboard } from "../adapter";
import { useHydrated } from "../hooks/use-hydrated";
import { Avatar, cx, I } from "./primitives";
import { Menu } from "./overlays";
import { Drawer, useSheetClose } from "./sheet";
import { useViewport } from "./viewport";

interface ShellState {
  openNav: () => void;
  /** Desktop: the sidebar folded away (the panel button). */
  folded: boolean;
  setFolded: (folded: boolean) => void;
}
const ShellContext = createContext<ShellState>({ openNav: () => {}, folded: false, setFolded: () => {} });
export const useShell = () => useContext(ShellContext);

export type ShellDetail = { node: React.ReactNode; onClose: () => void };
const ShellDetailContext = createContext<(detail: ShellDetail | null) => void>(() => {});
/** A page fills the detail slot itself (Assets' asset panel); the app's `detail` prop wins. */
export const useShellDetail = () => useContext(ShellDetailContext);

const FOLD_KEY = "oi-sidebar-folded";

export function Shell({
  sidebar,
  top,
  detail: detailProp,
  banner,
  children,
}: {
  sidebar: React.ReactNode;
  top: React.ReactNode;
  /** A full-width bar above the whole app, sidebar included (Cloud: files not loading at a limit). */
  banner?: React.ReactNode;
  /** The asset detail: a floating column on desktop, a panel or a sheet below. */
  detail?: { node: React.ReactNode; onClose: () => void } | null;
  children: React.ReactNode;
}) {
  const vp = useViewport();
  // The crumbs and the page mount on the client only: their skeletons then come
  // from the shapes remembered last visit (localStorage), not the server's guess,
  // so nothing moves when the browser takes over.
  const hydrated = useHydrated();
  const [pageDetail, setPageDetail] = useState<ShellDetail | null>(null);
  const detail = detailProp ?? pageDetail;
  const [nav, setNav] = useState(false);
  const [folded, setFoldedState] = useState(false);
  // Column transitions start after the stored fold has painted, so a folded sidebar does not fold on load.
  const [anim, setAnim] = useState(false);
  const { usePathname } = useDashboard();
  const pathname = usePathname();
  useModeSwitch(pathname.startsWith("/settings"));

  useEffect(() => {
    setFoldedState(localStorage.getItem(FOLD_KEY) === "1");
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => setAnim(true));
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  // Following a link in the drawer closes it.
  useEffect(() => setNav(false), [pathname]);
  const appRef = useRef<HTMLDivElement>(null);
  const columns = `${folded ? "0px" : "216px"} minmax(0,1fr) ${detail ? "342px" : "0"}`;
  useSteadyGrids(appRef, columns, vp);
  const setFolded = (f: boolean) => {
    setFoldedState(f);
    localStorage.setItem(FOLD_KEY, f ? "1" : "0");
    // The button pressed is gone (inert or unmounted): hand focus to its counterpart.
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(f ? '[aria-label="Show sidebar"]' : '[aria-label="Hide sidebar"]')?.focus(),
    );
  };
  const ctx = { openNav: () => setNav(true), folded, setFolded };
  // The bar takes its height from the app, which then fills what is left.
  const withBanner = (app: React.ReactNode) =>
    banner ? (
      <div className="v31-bannered">
        {banner}
        {app}
      </div>
    ) : (
      app
    );

  if (vp !== "desktop") {
    return (
      <ShellContext.Provider value={ctx}>
      <ShellDetailContext.Provider value={setPageDetail}>
        {withBanner(
          <div className={cx("app nar", vp === "mobile" ? "is-m" : "is-t")}>
            <main className="frame mok">
              {hydrated && top}
              {hydrated && children}
            </main>
          </div>,
        )}
        {nav && (
          <Drawer dir="left" cls="drawer" onClose={() => setNav(false)} label="Navigation">
            {sidebar}
          </Drawer>
        )}
        {detail &&
          (vp === "mobile" ? (
            <Drawer cls="dsheet" onClose={detail.onClose} label="Details">
              {detail.node}
            </Drawer>
          ) : (
            <Drawer dir="right" cls="tpanel" onClose={detail.onClose} label="Details">
              {detail.node}
            </Drawer>
          ))}
      </ShellDetailContext.Provider>
      </ShellContext.Provider>
    );
  }

  return (
    <ShellContext.Provider value={ctx}>
      <ShellDetailContext.Provider value={setPageDetail}>
      {withBanner(
      <div
        ref={appRef}
        className={cx("app", anim && "v31-anim")}
        style={{ gridTemplateColumns: columns }}
      >
        <div className="v31-sidewrap" inert={folded || undefined}>
          {sidebar}
        </div>
        <main className="frame" style={folded ? { marginLeft: 12 } : undefined}>
          {hydrated && top}
          {hydrated && children}
        </main>
        {detail ? detail.node : <span />}
      </div>,
      )}
    </ShellDetailContext.Provider>
      </ShellContext.Provider>
  );
}

/**
 * App to Settings and back: a drill-down, as iOS Settings or a nested menu. The
 * two sidebars move as one strip across the column, the old one leaving as the
 * new one arrives: Settings comes in from the right, the app comes back from the
 * left. Reduced motion: a cross-fade in place. The page changes like any navigation.
 */
function useModeSwitch(settings: boolean) {
  const prev = useRef(settings);
  const snap = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const wrap = document.querySelector(".v31-sidewrap");
    const side = wrap?.querySelector(":scope > .side");
    if (prev.current !== settings && wrap && side && snap.current) {
      const old = snap.current as HTMLElement;
      old.classList.add("v31-sideold");
      old.setAttribute("aria-hidden", "true");
      old.inert = true;
      wrap.append(old);
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const d = settings ? 100 : -100;
      const t = still
        ? { duration: 200, easing: "ease" }
        : { duration: 340, easing: "cubic-bezier(.32,.72,0,1)" };
      side.animate(
        still ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateX(${d}%)` }, { transform: "none" }],
        t,
      );
      old
        .animate(still ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: "none" }, { transform: `translateX(${-d}%)` }], {
          ...t,
          fill: "forwards",
        })
        .finished.then(() => old.remove(), () => old.remove());
    }
    prev.current = settings;
    snap.current = side?.cloneNode(true) as Element | null;
  });
}

/** Children mounted on the client only, so their skeletons recall last visit's shape. */
function OnClient({ children }: { children: React.ReactNode }) {
  return useHydrated() ? children : null;
}

/** A sidebar link (.nav), active when the current path matches. */
export function NavLink({
  href,
  icon,
  children,
  tag,
  external,
  exact,
  onClick,
}: {
  href: string;
  icon: string;
  children: React.ReactNode;
  tag?: React.ReactNode;
  external?: boolean;
  /** Active only on this exact path (default: this path and below). */
  exact?: boolean;
  onClick?: () => void;
}) {
  const { Link, usePathname } = useDashboard();
  const pathname = usePathname();
  external ??= /^https?:/.test(href);
  const on = !external && (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  const body = (
    <>
      <I n={icon} />
      {children}
      {tag}
      {external && (
        <span style={{ marginLeft: "auto", color: "var(--ink4)", display: "inline-flex" }}>
          <I n="ext" s="s" />
        </span>
      )}
    </>
  );
  if (external)
    return (
      <a className="nav" href={href} target="_blank" rel="noreferrer">
        {body}
      </a>
    );
  return (
    <Link className={cx("nav", on && "on")} href={href} aria-current={on ? "page" : undefined} onClick={onClick}>
      {body}
    </Link>
  );
}

/** "Build" and the like: a group title that folds its links away. */
export function NavGroup({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  const key = `oi-nav-${id}`;
  const [open, setOpen] = useState(true);
  // Animate only a fold the user asked for, not the stored state applied on load.
  const [anim, setAnim] = useState(false);
  useEffect(() => setOpen(localStorage.getItem(key) !== "0"), [key]);
  return (
    <>
      <button
        type="button"
        className={cx("grp", anim && "v31-anim")}
        aria-expanded={open}
        onClick={() => {
          setAnim(true);
          setOpen(!open);
          localStorage.setItem(key, open ? "0" : "1");
        }}
        style={{ width: "100%", textAlign: "left" }}
      >
        {label}
        <I n="down" className={open ? undefined : "v31-rot"} />
      </button>
      <div className={cx("v31-fold", anim && "v31-anim")} data-open={open} inert={!open || undefined}>
        <div>{children}</div>
      </div>
    </>
  );
}

/** The app sidebar: brand with search and fold, the product's links, a footer. */
export function SidebarApp({
  brand,
  tag,
  homeHref = "/get-started",
  onSearch,
  children,
  notice,
  footer,
  account,
}: {
  brand: React.ReactNode;
  /** A small badge after the name, telling this app apart ("Admin"). */
  tag?: React.ReactNode;
  /** Where the brand leads (the admin panel has no Home). */
  homeHref?: string;
  /** The search button; left out when there is nothing to search. */
  onSearch?: () => void;
  children: React.ReactNode;
  notice?: React.ReactNode;
  footer: React.ReactNode;
  account: React.ReactNode;
}) {
  const { Link } = useDashboard();
  const { setFolded } = useShell();
  const closeDrawer = useSheetClose();
  const vp = useViewport();
  return (
    <aside className="side">
      <div className="brand">
        <Link href={homeHref} style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          {brand}
          <b>Openinary</b>
          {tag}
        </Link>
        <span className="tools">
          {onSearch && (
            <button type="button" className="iconbtn" aria-label="Search" onClick={onSearch}>
              <I n="search" s="s" />
            </button>
          )}
          <button
            type="button"
            className="iconbtn"
            aria-label={vp === "desktop" ? "Hide sidebar" : "Close menu"}
            onClick={() => (vp === "desktop" ? setFolded(true) : closeDrawer?.())}
          >
            <I n="panel" s="s" />
          </button>
        </span>
      </div>
      <div style={{ height: 10 }} />
      {children}
      <div className="foot">
        {notice}
        {footer}
        <div className="v31-acctslot">
          <OnClient>{account}</OnClient>
        </div>
      </div>
    </aside>
  );
}

export interface SettingsNavItem {
  href: string;
  title: string;
  icon: string;
  tag?: React.ReactNode;
}

/** Settings mode: Back to app, a search over the pages, then the groups. */
export function SidebarSettings({
  backHref,
  groups,
  account,
}: {
  backHref: string;
  groups: { label: string; items: SettingsNavItem[] }[];
  account: React.ReactNode;
}) {
  const { Link } = useDashboard();
  const [q, setQ] = useState("");
  const match = (t: string) => t.toLowerCase().includes(q.trim().toLowerCase());
  const shown = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => match(i.title) || match(g.label)) }))
    .filter((g) => g.items.length);
  return (
    <aside className="side">
      <Link className="nav" href={backHref}>
        <I n="back" />
        Back to app
      </Link>
      <label className="searchf">
        <I n="search" s="s" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search settings"
          aria-label="Search settings"
          className="v31-bare"
        />
      </label>
      {shown.map((g) => (
        <div key={g.label}>
          <div className="grp">{g.label}</div>
          {g.items.map((i) => (
            <NavLink key={i.href} href={i.href} icon={i.icon} tag={i.tag}>
              {i.title}
            </NavLink>
          ))}
        </div>
      ))}
      {!shown.length && <div className="f" style={{ padding: "10px", fontSize: 12 }}>No settings match</div>}
      <div className="foot">
        <div className="v31-acctslot">
          <OnClient>{account}</OnClient>
        </div>
      </div>
    </aside>
  );
}

/** The account row at the bottom of the sidebar, opening the account menu upward. */
export function AccountRow({
  name,
  email,
  image,
  children,
}: {
  name: string;
  email?: string | null;
  image?: string | null;
  children: React.ReactNode;
}) {
  return (
    <Menu
      align="start"
      side="top"
      width={240}
      trigger={
        <button type="button" className="acct" style={{ width: "100%", textAlign: "left" }}>
          <Avatar name={name} image={image} />
          <div style={{ flex: 1, minWidth: 0, lineHeight: 1.3 }}>
            <div className="trunc" style={{ fontWeight: 500 }}>
              {name}
            </div>
            {email && (
              <div className="f trunc" style={{ fontSize: 12 }}>
                {email}
              </div>
            )}
          </div>
          <span className="f">
            <I n="updown" s="s" />
          </span>
        </button>
      }
    >
      {children}
    </Menu>
  );
}

/** The sticky breadcrumb bar: crumbs separated by "/", page actions on the right. */
export function TopBar({
  crumbs,
  mobileCrumbs,
  onSearch,
  end,
}: {
  crumbs: React.ReactNode[];
  /** Phones: the short trail (workspace and bucket only), then a search button. */
  mobileCrumbs?: React.ReactNode[];
  onSearch?: () => void;
  end?: React.ReactNode;
}) {
  const vp = useViewport();
  const { openNav, folded, setFolded } = useShell();
  const mobile = vp === "mobile" && mobileCrumbs;
  const parts = (mobile ? mobileCrumbs : crumbs).filter(Boolean);
  if (mobile && onSearch)
    end = (
      <button type="button" className="iconbtn" aria-label="Search" onClick={onSearch}>
        <I n="search" s="s" />
      </button>
    );
  return (
    <div className="top">
      {vp !== "desktop" ? (
        <button type="button" className="iconbtn navbtn" aria-label="Menu" onClick={openNav}>
          <I n="menu" />
        </button>
      ) : (
        folded && (
          <button
            type="button"
            className="iconbtn v31-fadein"
            aria-label="Show sidebar"
            onClick={() => setFolded(false)}
            style={{ marginRight: 4 }}
          >
            <I n="panel" s="s" />
          </button>
        )
      )}
      {parts.map((c, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: crumbs are positional
        <span key={i} style={{ display: "contents" }}>
          {i > 0 && <span className="sep">/</span>}
          {c}
        </span>
      ))}
      {end && (
        <>
          <span className="tsp" style={{ flex: 1 }} />
          {end}
        </>
      )}
    </div>
  );
}

/** A crumb: a link, a menu trigger, or the current page. */
export const Crumb = forwardRef<
  HTMLButtonElement,
  { href?: string; cur?: boolean; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>
>(function Crumb({ href, cur, children, ...rest }, ref) {
  const { Link } = useDashboard();
  if (href)
    return (
      <Link className={cx("crumb", cur && "cur")} href={href}>
        {children}
      </Link>
    );
  if (!rest.onClick && !rest.onPointerDown && !rest["aria-haspopup"])
    return (
      <span className={cx("crumb", cur && "cur")} aria-current={cur ? "page" : undefined}>
        {children}
      </span>
    );
  return (
    <button ref={ref} type="button" className={cx("crumb", cur && "cur")} {...rest}>
      {children}
    </button>
  );
});

/**
 * The card above the sidebar's footer ("Update available"). Dismissed per
 * `id` (a release, say), remembered in this browser.
 */
export function SidebarNotice({
  id,
  title,
  children,
  action,
}: {
  id: string;
  title: React.ReactNode;
  children: React.ReactNode;
  action: React.ReactNode;
}) {
  const key = `oi-notice-${id}`;
  const [shown, setShown] = useState(false);
  useEffect(() => setShown(localStorage.getItem(key) !== "1"), [key]);
  if (!shown) return null;
  return (
    <div className="notice v31-in">
      <div style={{ display: "flex", alignItems: "center" }}>
        <b>{title}</b>
        <button
          type="button"
          className="iconbtn"
          aria-label="Dismiss"
          style={{ marginLeft: "auto", width: 20, height: 20 }}
          onClick={() => {
            localStorage.setItem(key, "1");
            setShown(false);
          }}
        >
          <I n="x" s="xs" />
        </button>
      </div>
      <div className="q" style={{ margin: "3px 0 10px" }}>
        {children}
      </div>
      {action}
    </div>
  );
}

/**
 * While the sidebar or the detail column slides, the frame's width moves every
 * frame, and an auto-fill grid in it (the asset tiles, the folders) would
 * change its column count partway through: tiles jump to another row and
 * change size in one frame. So when the slide starts, each grid takes its final
 * layout at once, frozen in pixels, and every tile glides there from where it
 * was (FLIP: transform only), on the slide's own curve and duration; a tile
 * changing rows travels under the others. The grid's height follows the same
 * way, so what sits below it does not jump. Released when the slide ends,
 * where auto-fill lands on that same layout.
 *
 * Started in a layout effect, before the first frame is painted: the
 * transitionrun event can arrive a frame late, once the grid has already
 * reflowed at the moving width.
 */
function useSteadyGrids(appRef: React.RefObject<HTMLDivElement | null>, columns: string, vp: string) {
  const prev = useRef(columns);
  const held = useRef<{ g: HTMLElement; anims: Animation[] }[]>([]);
  const release = useCallback(() => {
    for (const { g, anims } of held.current) {
      for (const a of anims) a.cancel();
      g.style.gridTemplateColumns = "";
      g.style.alignContent = "";
      g.style.height = "";
    }
    held.current = [];
    const frame = appRef.current?.querySelector<HTMLElement>("main.frame");
    if (frame) frame.style.overflowX = "";
  }, [appRef]);

  useLayoutEffect(() => {
    const from = prev.current;
    prev.current = columns;
    const app = appRef.current;
    if (!app || from === columns) return;
    release();
    const cs = getComputedStyle(app);
    const duration = Number.parseFloat(cs.transitionDuration) * 1000;
    if (!app.classList.contains("v31-anim") || !duration) return;
    const px = (track: string | undefined) => Number.parseFloat(track ?? "") || 0;
    // Side columns, before and after; the middle one is the frame.
    const a = from.split(" ");
    const b = columns.split(" ");
    const delta = px(b[0]) + px(b.at(-1)) - (px(a[0]) + px(a.at(-1)));
    if (!delta) return;
    const timing = { duration, easing: cs.transitionTimingFunction };
    // Growing, the final grid is wider than the frame until the slide ends:
    // no scrollbar for that moment.
    const frame = app.querySelector<HTMLElement>("main.frame");
    if (frame && delta < 0) frame.style.overflowX = "hidden";
    // Every grid is measured before any changes: changing one moves the
    // ones below it.
    const grids = [...app.querySelectorAll<HTMLElement>("main .agrid, main .fgrid")]
      .filter((g) => g.offsetWidth) // not laid out: a hidden copy
      .map((g) => ({
        g,
        // The frame is zoomed: rects are screen pixels, styles CSS pixels.
        zoom: g.getBoundingClientRect().width / g.offsetWidth || 1,
        width: g.offsetWidth,
        h0: g.offsetHeight,
        first: [...g.children].map((t) => t.getBoundingClientRect()),
      }));
    const moved = grids.flatMap(({ g, zoom, width, h0, first }) => {
      // Lay it out at its final width, and keep exactly those tracks.
      g.style.width = `${width - delta / zoom}px`;
      const tracks = getComputedStyle(g).gridTemplateColumns;
      g.style.width = "";
      if (tracks.includes("(")) return [];
      g.style.gridTemplateColumns = tracks;
      // Its height is animated below: rows stay at the top, not stretched,
      // and it keeps its current height until then, so nothing under it moves.
      g.style.alignContent = "start";
      const h1 = g.offsetHeight;
      g.style.height = `${h0}px`;
      return [{ g, zoom, h0, h1, first }];
    });
    for (const { g, zoom, h0, h1, first } of moved) {
      const anims: Animation[] = [];
      [...g.children].forEach((child, i) => {
        const t = child as HTMLElement;
        const r0 = first[i];
        const r1 = t.getBoundingClientRect();
        if (!r0?.width || !r1.width || !r1.height) return;
        const dx = (r0.left - r1.left) / zoom;
        const dy = (r0.top - r1.top) / zoom;
        // Two scales: a tile with a label under its picture is not square.
        const sx = r0.width / r1.width;
        const sy = r0.height / r1.height;
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.002 && Math.abs(sy - 1) < 0.002) return;
        // A tile changing rows travels under the others rather than over them.
        const z = Math.abs(dy) > r1.height / zoom / 2 ? 0 : 1;
        anims.push(
          t.animate(
            [
              { transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, zIndex: z },
              { transformOrigin: "0 0", transform: "none", zIndex: z },
            ],
            timing,
          ),
        );
      });
      // Forwards: it holds the final height until the release clears both.
      if (h0 !== h1) anims.push(g.animate([{ height: `${h0}px` }, { height: `${h1}px` }], { ...timing, fill: "forwards" }));
      held.current.push({ g, anims });
    }
  }, [appRef, columns, release]);

  useEffect(() => {
    const app = appRef.current;
    if (!app) return;
    const onEnd = (e: TransitionEvent) => {
      if (e.target === app && e.propertyName === "grid-template-columns") release();
    };
    // Not transitioncancel: a slide cut short by the next one has already
    // been replaced by that one's hold, which this would undo.
    app.addEventListener("transitionend", onEnd);
    return () => {
      release();
      app.removeEventListener("transitionend", onEnd);
    };
  }, [appRef, vp, release]);
}
