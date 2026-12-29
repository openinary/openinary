/**
 * Values more than one app has to agree on: openinary.dev (apps/marketing),
 * its docs (apps/docs, served under /docs on the same origin), the Cloud
 * dashboard and the CLI. Data only: each app draws its own components.
 */

export const SITE_URL = "https://openinary.dev";
export const APP_URL = "https://app.openinary.dev";
/** The docs Worker answers openinary.dev/docs*, so from the site it is a path. */
export const DOCS_URL = "/docs";
/** The docs from anywhere else (dashboards, emails, prompts). */
export const DOCS_SITE_URL = `${SITE_URL}${DOCS_URL}`;

/** `next dev` port of apps/marketing, where the docs dev server sends site links. */
export const MARKETING_DEV_URL = "http://localhost:3200";

export const REPO = "openinary/openinary";
export const REPO_URL = `https://github.com/${REPO}`;

/** One PostHog project for the site, the docs and Cloud. The phc_ key is public by design. */
export const POSTHOG = {
  key: "phc_kSWX2q7bTDJPoqv5oLWAYzShJ5u7kaqjgzAzeosShVzc",
  /** marketing's reverse proxy (next.config.ts), on the same origin as the docs. */
  apiHost: "/ingest",
  uiHost: "https://eu.posthog.com",
  defaults: "2025-05-24",
} as const;

/** localStorage key of the theme choice: next-themes' default, read by the docs too. */
export const THEME_STORAGE_KEY = "theme";

/**
 * Hint cookie the Cloud app writes on .openinary.dev while someone is signed
 * in, so the site and the docs can say "Dashboard" instead of "Sign in".
 */
export const SIGNED_IN_COOKIE = "openinary_signed_in";

export function isSignedIn(cookie: string): boolean {
  return new RegExp(`(?:^|; )${SIGNED_IN_COOKIE}=1(?:;|$)`).test(cookie);
}

/** `?plan=payg` on the app: kept through sign-up, it opens on the paid plan. */
export const PLAN_PARAM = "plan";
export const PAYG_PLAN_PARAM = "payg";
export const PAYG_SIGNUP_URL = `${APP_URL}/?${PLAN_PARAM}=${PAYG_PLAN_PARAM}`;

/**
 * A menu entry. `href` is a path on openinary.dev (docs pages under /docs) or
 * a full URL; `icon` is a Solar icon name, `solar:<icon>-bold-duotone` in Iconify.
 */
export type NavItem = { href: string; label: string; description: string; icon: string };
export type NavLink = { href: string; label: string };

export const productMenu: NavItem[] = [
  { href: "/features#images", label: "Images", description: "Resize, crop and convert from the URL.", icon: "gallery-wide" },
  { href: "/features#video", label: "Video", description: "Transcode and thumbnail on request.", icon: "videocamera-record" },
  { href: "/features#uploads", label: "Uploads", description: "API, signed uploads, drop-in widget.", icon: "upload-minimalistic" },
  { href: "/features#delivery", label: "Delivery", description: "Cached at the edge after the first hit.", icon: "bolt" },
  { href: "/features#storage", label: "Storage", description: "S3, R2, MinIO, the bucket you own.", icon: "server-square" },
  { href: "/features#dashboard", label: "Dashboard", description: "Library, logs, keys and playgrounds.", icon: "widget-2" },
];

/** Slugs match apps/marketing/app/solutions/[slug]. */
export const solutionsMenu: NavItem[] = [
  { href: "/solutions/developers", label: "Developers", description: "One URL in, the right file out.", icon: "code-square" },
  { href: "/solutions/startups", label: "Startups", description: "Cloudinary features, not its bill.", icon: "rocket-2" },
  { href: "/solutions/agencies", label: "Agencies", description: "One media stack for every client.", icon: "users-group-rounded" },
  { href: "/solutions/ecommerce", label: "E-commerce", description: "Product images at every size.", icon: "bag-4" },
];

export const resourcesMenu: NavItem[] = [
  { href: DOCS_URL, label: "Documentation", description: "Guides for Cloud and self-hosting.", icon: "book-2" },
  { href: "/changelog", label: "Changelog", description: "What shipped.", icon: "history" },
  { href: "/security", label: "Security", description: "How your files stay yours.", icon: "shield-check" },
  { href: `${DOCS_URL}/api-reference`, label: "API Reference", description: "Every endpoint, with examples.", icon: "code-square" },
];

/** The header's plain links, after the three menus. */
export const headerLinks: NavLink[] = [
  { href: "/pricing", label: "Pricing" },
  { href: "/sponsors", label: "Sponsors" },
];

export const footerColumns: { title: string; links: NavLink[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "Features" },
      { href: "/pricing", label: "Pricing" },
      { href: "/compare", label: "Compare" },
      { href: "/changelog", label: "Changelog" },
    ],
  },
  {
    title: "Solutions",
    links: solutionsMenu.map(({ href, label }) => ({ href, label })),
  },
  {
    title: "Resources",
    links: [
      { href: DOCS_URL, label: "Docs" },
      { href: `${DOCS_URL}/migrate-from-cloudinary`, label: "Migrate from Cloudinary" },
      { href: "/cloudinary-url-converter", label: "Cloudinary URL converter" },
      { href: "/security", label: "Security" },
      { href: "/open-source", label: "Open source" },
      { href: "/status", label: "Status" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: REPO_URL, label: "GitHub" },
      { href: "/sponsors", label: "Sponsors" },
      { href: "mailto:hello@openinary.dev", label: "Contact" },
      { href: "/legal", label: "Legal notice" },
      { href: "https://openalternative.co/openinary", label: "Open Alternative" },
    ],
  },
];

export const legalLinks: NavLink[] = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/legal", label: "Legal" },
];

/**
 * The Openinary mark in a 104 by 104 box: the top (`body`), the six rays
 * under the burst from left to right, and the six wedges (polygons, right to
 * left) the hover wave clips the top into. Each wedge is fanned from the
 * burst's centre and overlaps its neighbours by a degree, so no seam shows.
 */
export const MARK = {
  size: 104,
  body: "M63.4224 0C74.1457 0 79.5076 0.00142637 83.8372 1.44547C92.2236 4.24338 98.8059 10.8255 101.604 19.2119C103.048 23.5415 103.049 28.9035 103.049 39.6268V51.5658H70.8692L94.079 41.6991L87.1948 37.1294L64.6757 45.8249L75.2468 31.837L67.6443 29.7557L55.9709 42.8381L55.1017 28.1043H47.3575L46.4747 42.8381L34.8103 29.7557L27.2125 31.837L37.7698 45.8206L15.2643 37.1294L8.38006 41.6991L31.5853 51.5658H0L0 39.6268C0 28.9035 0.00142637 23.5415 1.44547 19.2119C4.24338 10.8255 10.8255 4.24338 19.2119 1.44547C23.5415 0.00142637 28.9035 0 39.6268 0L63.4224 0Z",
  rays: [
    "M29.8745 59.2686L0.0274456 70.7959C0.00181909 68.6514 0 66.2192 0 63.4222L0 59.2686H29.8745Z",
    "M8.97896 95.5252C5.57455 92.3613 2.95561 88.3653 1.44514 83.8378C1.18358 83.0536 0.966405 82.2365 0.791016 81.3587L34.3251 67.1006L8.97896 95.5252Z",
    "M42.9136 103.049H39.6245C31.0807 103.049 25.9403 103.047 22.0137 102.317L44.7386 72.2227L42.9136 103.049Z",
    "M80.5019 102.409C76.6427 103.046 71.5864 103.049 63.4218 103.049H59.5335L57.6992 72.2139L80.5019 102.409Z",
    "M102.201 81.5916C102.035 82.3812 101.839 83.1237 101.601 83.8376C100.042 88.5111 97.3051 92.6215 93.7383 95.8315L68.1133 67.0957L102.201 81.5916Z",
    "M103.051 63.4222C103.051 66.3192 103.043 68.8248 103.015 71.0244L72.582 59.2686H103.051V63.4222Z",
  ],
  wedges: [
    "51.2,55.5 211.2,58.3 208.2,24.7 198.3,-7.5",
    "51.2,55.5 200.4,-2.4 180,-39.4 150.6,-69.9",
    "51.2,55.5 154.9,-66.3 105.1,-95.1 48.4,-104.5",
    "51.2,55.5 54,-104.5 -2.7,-95.1 -52.5,-66.3",
    "51.2,55.5 -48.2,-69.9 -77.6,-39.4 -98,-2.4",
    "51.2,55.5 -95.9,-7.5 -105.8,24.7 -108.8,58.3",
  ],
} as const;

/** GitHub's mark, in a 24 by 24 box. */
export const GITHUB_MARK_PATH =
  "M12 2C6.48 2 2 6.48 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2Z";
