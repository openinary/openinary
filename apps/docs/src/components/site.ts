/** The marketing site's control classes (apps/marketing/components/site/ui.tsx and header.tsx). */
import { withBase } from "@cloudflare/nimbus-docs/runtime";
import { APP_URL as CLOUD_APP_URL, DOCS_URL, MARKETING_DEV_URL } from "@openinary/site";

export { REPO_URL } from "@openinary/site";

/**
 * Where the marketing pages are. In production the docs share openinary.dev
 * with them, so their links are plain paths (/pricing). `astro dev` serves the
 * docs alone, so links go to the marketing dev server instead; set
 * PUBLIC_MARKETING_URL to point them elsewhere.
 */
const MARKETING: string =
  import.meta.env.PUBLIC_MARKETING_URL ?? (import.meta.env.DEV ? MARKETING_DEV_URL : "");

/** A marketing page: `site("/pricing")`. */
export const site = (path: string) => `${MARKETING}${path}`;

/** A docs page, under the /docs base: `docs("/api-reference")`. */
export const docs = (path: string) => withBase(path, import.meta.env.BASE_URL);

/** A shared link (@openinary/site): docs paths stay in the docs, the rest go to `site()`. */
export const href = (path: string) =>
  path === DOCS_URL || path.startsWith(`${DOCS_URL}/`)
    ? docs(path.slice(DOCS_URL.length) || "/")
    : path.startsWith("/")
      ? site(path)
      : path;

/** The Cloud dashboard; PUBLIC_APP_URL points it at a local one. */
export const APP_URL: string = import.meta.env.PUBLIC_APP_URL ?? CLOUD_APP_URL;

export const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-[var(--nb-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-page";

/** Header and footer links: 32px, 13px medium, a chip on hover. */
export const linkClass = `press inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium text-ink-11 no-underline hover:bg-chip hover:text-ink-12 ${focusRing}`;

/** Buttons: 32px, a hairline and a 1px drop. */
const buttonBase = `press inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] border-[0.5px] px-3 text-[13px] font-medium leading-5 tracking-[-0.01em] no-underline shadow-(--btn-shadow) transition-[filter] hover:brightness-110 ${focusRing}`;

export const buttonClass = {
  primary: `${buttonBase} border-(--btn-primary-bg) bg-(--btn-primary-bg) text-(--btn-primary-fg)`,
  secondary: `${buttonBase} border-(--btn-secondary-border) [background:var(--btn-secondary-bg)] text-ink-12`,
  accent: `${buttonBase} border-[#3d5aea] bg-linear-to-b from-[#4d6cf3] to-[#3351e7] text-white`,
};
