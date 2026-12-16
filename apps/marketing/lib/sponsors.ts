import { cached } from "./transparency";

/**
 * Sponsors pay by Stripe subscription, and the subscription is the record:
 * what they typed sits in its metadata, so an active one is on the site and an
 * ended one is off it. No webhook, no table. To take one down at once, add
 * `hidden` to the subscription's metadata in the Stripe dashboard.
 *
 * STRIPE_SECRET_KEY: a restricted key is enough, with write on Checkout
 * Sessions and Files, and read on Subscriptions. Without it the page offers an
 * email address instead of the form.
 */

export const SPONSOR_PRICE = 50;
export const SPONSOR_PLACES = 3;
export const MAX_LOGO_BYTES = 256 * 1024;
const PLACEMENT = "founding-sponsor";

export type Sponsor = { id: string; name: string; url: string; tagline: string };
type StoredSponsor = Sponsor & { logo: string };
export type SponsorInput = Omit<StoredSponsor, "id" | "logo"> & { logo: File };

export const canCheckout = () => Boolean(process.env.STRIPE_SECRET_KEY);

async function stripe(url: string, body?: URLSearchParams | FormData) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Stripe ${new URL(url).pathname}: ${res.status}`);
  return res.json();
}

/** A public https address, tagged so the sponsor can count the visits too. */
export function sponsorUrl(raw: string): string | null {
  const text = raw.trim();
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    if (url.protocol !== "https:" || !url.hostname.includes(".") || url.username || url.password) return null;
    if (!url.searchParams.has("utm_source")) url.searchParams.set("utm_source", "openinary");
    return url.href.length <= 400 ? url.href : null;
  } catch {
    return null;
  }
}

type Subscription = { id: string; status: string; created: number; metadata: Record<string, string> };

/** past_due stays up: Stripe is still retrying the card. */
export function toSponsors(subscriptions: Subscription[]): StoredSponsor[] {
  return subscriptions
    .filter((s) => ["active", "past_due"].includes(s.status) && s.metadata.placement === PLACEMENT && !s.metadata.hidden)
    .sort((a, b) => a.created - b.created)
    .flatMap(({ id, metadata: { name, url, tagline, logo } }) => {
      const href = sponsorUrl(url ?? "");
      return name && href && logo ? [{ id, name, url: href, tagline: tagline ?? "", logo }] : [];
    });
}

async function loadSponsors(): Promise<StoredSponsor[]> {
  // ponytail: one page of 100, ended subscriptions included; paginate past that.
  const query = new URLSearchParams({ query: `metadata["placement"]:"${PLACEMENT}"`, limit: "100" });
  return toSponsors((await stripe(`https://api.stripe.com/v1/subscriptions/search?${query}`)).data);
}

/** Active sponsors, at most a minute old on a busy page. Empty when Stripe can't be reached. */
export async function getSponsors(): Promise<StoredSponsor[]> {
  if (!canCheckout()) return [];
  const sponsors = await cached("sponsors", 60, () =>
    loadSponsors().catch((error) => {
      console.error("sponsors: Stripe failed", error);
      return null;
    }),
  );
  return sponsors ?? [];
}

/** PNG or JPEG from its first bytes; the name and type the browser sends prove nothing. */
export function imageType(bytes: Uint8Array): "image/png" | "image/jpeg" | null {
  const starts = (...magic: number[]) => magic.every((b, i) => bytes[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  return starts(0xff, 0xd8, 0xff) ? "image/jpeg" : null;
}

export async function getLogo(sponsor: StoredSponsor) {
  // Only ever a file link Stripe made for us.
  if (!sponsor.logo.startsWith("https://files.stripe.com/")) return null;
  const res = await fetch(sponsor.logo, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  const type = imageType(bytes);
  return type && { bytes, type };
}

/** Why the form can't go through, or the Stripe page to pay on. */
export async function startCheckout(input: SponsorInput, origin: string): Promise<{ error: string } | { url: string }> {
  const name = input.name.trim();
  const tagline = input.tagline.trim();
  const url = sponsorUrl(input.url);
  if (!name || name.length > 40) return { error: "Enter a name of 40 characters or fewer." };
  if (!tagline || tagline.length > 80) return { error: "Enter a tagline of 80 characters or fewer." };
  if (!url) return { error: "Enter a website that starts with https." };
  if (!input.logo.size || input.logo.size > MAX_LOGO_BYTES) return { error: "Choose a logo of 256 KB or less." };
  const bytes = new Uint8Array(await input.logo.arrayBuffer());
  const type = imageType(bytes);
  if (!type) return { error: "The logo has to be a PNG or a JPEG." };

  // ponytail: two people paying for the last place in the same minute both get one.
  if ((await loadSponsors()).length >= SPONSOR_PLACES) return { error: "The last place has just been taken." };

  const file = new FormData();
  file.set("purpose", "business_logo");
  file.set("file_link_data[create]", "true");
  file.set("file", new Blob([bytes], { type }), type === "image/png" ? "logo.png" : "logo.jpg");
  const logo: string = (await stripe("https://files.stripe.com/v1/files", file)).links.data[0].url;

  const session = await stripe(
    "https://api.stripe.com/v1/checkout/sessions",
    new URLSearchParams({
      mode: "subscription",
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][unit_amount]": String(SPONSOR_PRICE * 100),
      "line_items[0][price_data][recurring][interval]": "month",
      "line_items[0][price_data][product_data][name]": "Openinary founding sponsor",
      "subscription_data[metadata][placement]": PLACEMENT,
      "subscription_data[metadata][name]": name,
      "subscription_data[metadata][url]": url,
      "subscription_data[metadata][tagline]": tagline,
      "subscription_data[metadata][logo]": logo,
      success_url: `${origin}/sponsors?paid=1`,
      cancel_url: `${origin}/sponsors#book`,
    }),
  );
  return { url: session.url };
}

const escapeXml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The README's sponsors, as one image: GitHub shows no live HTML, and an SVG
 * there can't load files, so the logos travel inside it. Grey reads on both
 * of GitHub's themes.
 */
export function readmeSvg(sponsors: { name: string; logo: string | null }[]): string {
  const width = 240;
  const cells = sponsors.length ? sponsors : [{ name: "Your logo here", logo: null }];
  const body = cells
    .map(({ name, logo }, i) => {
      const x = i * width;
      const mark = logo
        ? `<image x="${x}" y="8" width="32" height="32" href="${logo}"/>`
        : `<rect x="${x + 0.5}" y="8.5" width="31" height="31" rx="7" fill="none" stroke="#808080" stroke-dasharray="3 3"/>`;
      return `${mark}<text x="${x + 42}" y="29" fill="#808080" font-family="system-ui,sans-serif" font-size="15" font-weight="500">${escapeXml(name.length > 22 ? `${name.slice(0, 21)}…` : name)}</text>`;
    })
    .join("");
  const w = cells.length * width;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="48" viewBox="0 0 ${w} 48" role="img" aria-label="${escapeXml(cells.map((c) => c.name).join(", "))}">${body}</svg>`;
}
