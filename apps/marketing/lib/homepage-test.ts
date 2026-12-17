/**
 * The homepage test: "/" shows one of three pages, drawn once per browser.
 *
 *   worker.mjs             draws the version and keeps it in a cookie
 *   next.config.ts         rewrites "/" to the version's page
 *   instrumentation-client puts the version on every PostHog event
 *
 * PostHog only measures. Its experiment counts a person from their
 * $feature_flag_called, which the SDK never sends here (nothing asks it for the
 * flag): instrumentation-client sends it itself on "/", see exposure().
 *
 * To look at one without being counted: /?home=precedente, marketing or developpeur,
 * with &utm_source=winkfold for what Winkfold's visitors get.
 * To end the test: drop the worker's draw and the rewrites, keep the winner.
 */
export const HOME_COOKIE = "openinary_home";
/** The key of the PostHog experiment's flag. */
export const HOME_FLAG = "homepage-test";
/** Version -> the page "/" shows. */
export const HOME_PAGES = { precedente: "/", marketing: "/home-2", developpeur: "/home-3" } as const;
export type HomeVersion = keyof typeof HOME_PAGES;
const versions = Object.keys(HOME_PAGES) as HomeVersion[];
/** After the version in the cookie of someone who is only looking. */
const PREVIEW = ".preview";
const DAYS = 90;

const read = (cookies: string | null) => new RegExp(`(?:^|;\\s*)${HOME_COOKIE}=([^;]*)`).exec(cookies ?? "")?.[1];
const isVersion = (v: string | null | undefined): v is HomeVersion => versions.includes(v as HomeVersion);

/** The version this browser was drawn, null for a preview or no draw at all. */
export function drawnVersion(cookies: string | null): HomeVersion | null {
  const value = read(cookies);
  return isVersion(value) ? value : null;
}

/**
 * The version to give a request, null when it keeps what it has. Only a
 * browser opening a page is drawn: crawlers, link previews and uptime checks
 * don't send Sec-Fetch-Dest and stay on the current homepage.
 */
export function draw(headers: Headers, random = Math.random()): HomeVersion | null {
  if (headers.get("sec-fetch-dest") !== "document") return null;
  const value = read(headers.get("cookie"));
  if (isVersion(value?.replace(PREVIEW, ""))) return null;
  return versions[Math.floor(random * versions.length)]!;
}

/**
 * The experiment's exposure for a page, null when there is none: only "/",
 * the page under test, and only for a drawn browser (not a preview).
 */
export function exposure(pathname: string, cookies: string | null) {
  const version = pathname === "/" ? drawnVersion(cookies) : null;
  return version && { $feature_flag: HOME_FLAG, $feature_flag_response: version };
}

export function homeCookie(value: string, hostname: string) {
  // One draw for openinary.dev and www.
  const shared = hostname === "openinary.dev" || hostname.endsWith(".openinary.dev");
  return `${HOME_COOKIE}=${value}; Path=/; Max-Age=${DAYS * 86_400}; SameSite=Lax${shared ? "; Domain=openinary.dev; Secure" : ""}`;
}

/** The cookie of someone looking at a version on purpose, null for everyone else. */
export function previewCookie(url: URL, cookies: string): string | null {
  const asked = url.searchParams.get("home");
  if (url.pathname === "/" && isVersion(asked)) return homeCookie(asked + PREVIEW, url.hostname);
  // Straight to /home-2 or /home-3, which no page links to.
  const direct = versions.find((v) => HOME_PAGES[v] === url.pathname && v !== "precedente");
  return direct && !drawnVersion(cookies) ? homeCookie(direct + PREVIEW, url.hostname) : null;
}

/**
 * PostHog files clicks on a page by its address, and the three versions share
 * one: each gets its preview's, which is also the page PostHog then shows
 * under the clicks. Other pages keep theirs.
 */
export function heatmapUrl(href: string, version: HomeVersion): string {
  const url = new URL(href);
  if (url.pathname !== "/") return href;
  const sponsored = url.searchParams.get("utm_source") === "winkfold";
  return `${url.origin}/?home=${version}${sponsored ? "&utm_source=winkfold" : ""}`;
}

/**
 * next.config's rewrites of "/". The asked version first, then the drawn one.
 * Winkfold's visitors keep their own opener, above the version's sections;
 * their link can't change, so it is told by its utm_source.
 */
const winkfold = { type: "query" as const, key: "utm_source", value: "winkfold" };
const rewritesTo = (pages: Record<HomeVersion, string>, only: (typeof winkfold)[]) =>
  versions
    .filter((v) => pages[v] !== "/")
    .flatMap((v) => [
      { source: "/", has: [{ type: "query" as const, key: "home", value: v }, ...only], destination: pages[v] },
      {
        source: "/",
        has: [{ type: "cookie" as const, key: HOME_COOKIE, value: `${v}(?:\\${PREVIEW})?` }, ...only],
        missing: [{ type: "query" as const, key: "home" }],
        destination: pages[v],
      },
    ]);
const WINKFOLD_PAGES = { precedente: "/lp/winkfold", marketing: "/home-2/winkfold", developpeur: "/home-3/winkfold" } as const;

export const homeRewrites = [
  ...rewritesTo(WINKFOLD_PAGES, [winkfold]),
  // No draw: a crawler, or a version nobody knows.
  { source: "/", has: [winkfold], destination: WINKFOLD_PAGES.precedente },
  ...rewritesTo(HOME_PAGES, []),
];
