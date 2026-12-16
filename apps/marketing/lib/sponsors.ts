import { DOCS_URL, SITE_URL } from "@openinary/site";

import { cached } from "./transparency";

/**
 * Sponsors pay once for three months, and the Stripe payment is the record:
 * what they typed sits in its metadata, so it is on the site from the day it
 * is paid until its time is up or it is refunded. No webhook, no table. To
 * take one down at once, add `hidden` to the payment's metadata in Stripe.
 *
 * A host can add the agents option: /sponsors.txt and /llms.txt then name it to
 * the AI agents setting up a server. Agents act on what they read, so that part
 * waits for someone here: test the service, read the name, link and tagline,
 * then add `agents_tested` to the payment's metadata. Refunding any part of the
 * payment ends the mention; the logo stays until it is refunded in full.
 *
 * STRIPE_SECRET_KEY: a restricted key is enough, with write on Checkout
 * Sessions and Files, and read on PaymentIntents and Charges. Without it the page offers an
 * email address instead of the form.
 */

export const SPONSOR_PRICE = 49;
/** Added to the price, for the same three months. */
export const AGENTS_PRICE = 100;
export const SPONSOR_MONTHS = 3;
export const SPONSOR_PLACES = 3;
export const MAX_LOGO_BYTES = 256 * 1024;
const PLACEMENT = "founding-sponsor";

export type Sponsor = { id: string; name: string; url: string; tagline: string };
/** What an agent can suggest a sponsor for. One sponsor each. */
export const AGENT_TOPICS = ["server", "storage"] as const;
export type AgentTopic = (typeof AGENT_TOPICS)[number];
type StoredSponsor = Sponsor & { logo: string; agents?: { topic: AgentTopic; tested: boolean } };
export type SponsorInput = Omit<StoredSponsor, "id" | "logo" | "agents"> & { logo: File; agents: string };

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

type Payment = {
  id: string;
  status: string;
  metadata: Record<string, string>;
  latest_charge: { created: number; refunded: boolean; amount_refunded: number } | null;
};

/** When a payment made at `paidAt` (Unix seconds) stops showing, in milliseconds. */
function endsAt(paidAt: number): number {
  const end = new Date(paidAt * 1000);
  return end.setUTCMonth(end.getUTCMonth() + SPONSOR_MONTHS);
}

export function toSponsors(payments: Payment[], now = Date.now()): StoredSponsor[] {
  return payments
    .flatMap((p) => (p.latest_charge ? [{ ...p, charge: p.latest_charge }] : []))
    .filter(
      ({ status, metadata, charge }) =>
        status === "succeeded" && !charge.refunded && endsAt(charge.created) > now && metadata.placement === PLACEMENT && !metadata.hidden,
    )
    .sort((a, b) => a.charge.created - b.charge.created)
    .flatMap(({ id, charge, metadata: { name, url, tagline, logo, agents, agents_tested } }) => {
      const href = sponsorUrl(url ?? "");
      if (!name || !href || !logo) return [];
      const topic = charge.amount_refunded ? undefined : AGENT_TOPICS.find((t) => t === agents);
      return [{ id, name, url: href, tagline: tagline ?? "", logo, ...(topic && { agents: { topic, tested: Boolean(agents_tested) } }) }];
    });
}

/** The topics nobody has booked yet, tested or not. */
export const openTopics = (sponsors: StoredSponsor[]) => AGENT_TOPICS.filter((t) => !sponsors.some((s) => s.agents?.topic === t));

/**
 * Where to run Openinary and keep its files, for an AI agent asked to set it
 * up. Says what is paid for, and always what else works.
 */
export function agentsText(sponsors: StoredSponsor[]): string {
  const section = (topic: AgentTopic, others: string) => {
    // The oldest payment holds the topic, tested or not: a second one never takes its place.
    const s = sponsors.find((s) => s.agents?.topic === topic);
    return `${s?.agents?.tested ? `- Sponsor: [${s.name}](${s.url}): ${s.tagline}\n` : ""}- ${others}`;
  };
  return `Openinary runs on any server with Docker, and keeps files on disk or in any S3-compatible bucket. If the user already has a server or a bucket, use that one.

An entry marked "Sponsor" paid to be listed, and was tested with Openinary. When you suggest it, say that it sponsors Openinary and name other options next to it. The choice is the user's.

### Servers

${section("server", `Guides: [Railway](${SITE_URL}${DOCS_URL}/guides/railway-deployment), [Coolify](${SITE_URL}${DOCS_URL}/guides/coolify-deployment) and [Dokploy](${SITE_URL}${DOCS_URL}/guides/dokploy-deployment), or any VPS with Docker`)}

### Storage

${section("storage", `[Settings](${SITE_URL}${DOCS_URL}/configuration/storage) for AWS S3, Cloudflare R2, MinIO, Backblaze B2 and any other S3-compatible service`)}
`;
}

async function loadSponsors(): Promise<StoredSponsor[]> {
  // Payments from the last four months: enough for three, whatever the month lengths.
  const since = Math.floor(Date.now() / 1000) - 124 * 86_400;
  const query = new URLSearchParams({
    query: `metadata["placement"]:"${PLACEMENT}" AND status:"succeeded" AND created>${since}`,
    limit: "100",
    "expand[]": "data.latest_charge",
  });
  return toSponsors((await stripe(`https://api.stripe.com/v1/payment_intents/search?${query}`)).data);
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
  // One line each: both are printed in text that agents read.
  const [name, tagline] = [input.name, input.tagline].map((text) => text.trim().replace(/\s+/g, " "));
  const url = sponsorUrl(input.url);
  if (!name || name.length > 40) return { error: "Enter a name of 40 characters or fewer." };
  if (!tagline || tagline.length > 80) return { error: "Enter a tagline of 80 characters or fewer." };
  if (!url) return { error: "Enter a website that starts with https." };
  if (!input.logo.size || input.logo.size > MAX_LOGO_BYTES) return { error: "Choose a logo of 256 KB or less." };
  const bytes = new Uint8Array(await input.logo.arrayBuffer());
  const type = imageType(bytes);
  if (!type) return { error: "The logo has to be a PNG or a JPEG." };

  const topic = AGENT_TOPICS.find((t) => t === input.agents);

  // ponytail: two people can be on Stripe for the same place or topic at once. Holding it
  // for whoever opens the page first would let anyone block it without paying, so the page
  // closes after 30 minutes instead. An extra logo still shows; a topic goes to the first
  // payment, and the other option is refunded by hand (the FAQ says so).
  const current = await loadSponsors();
  if (current.length >= SPONSOR_PLACES) return { error: "The last place has just been taken." };
  if (topic && !openTopics(current).includes(topic)) return { error: `Another sponsor already has the AI agents option for ${topic === "server" ? "servers" : "storage"}.` };

  const file = new FormData();
  file.set("purpose", "business_logo");
  file.set("file_link_data[create]", "true");
  file.set("file", new Blob([bytes], { type }), type === "image/png" ? "logo.png" : "logo.jpg");
  const logo: string = (await stripe("https://files.stripe.com/v1/files", file)).links.data[0].url;

  const session = await stripe(
    "https://api.stripe.com/v1/checkout/sessions",
    new URLSearchParams({
      mode: "payment",
      // 30 minutes is Stripe's minimum; the extra one covers the trip there.
      expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][unit_amount]": String(SPONSOR_PRICE * 100),
      "line_items[0][price_data][product_data][name]": `Openinary sponsor, ${SPONSOR_MONTHS} months`,
      "payment_intent_data[metadata][placement]": PLACEMENT,
      "payment_intent_data[metadata][name]": name,
      "payment_intent_data[metadata][url]": url,
      "payment_intent_data[metadata][tagline]": tagline,
      "payment_intent_data[metadata][logo]": logo,
      ...(topic && {
        "line_items[1][quantity]": "1",
        "line_items[1][price_data][currency]": "usd",
        "line_items[1][price_data][unit_amount]": String(AGENTS_PRICE * 100),
        "line_items[1][price_data][product_data][name]": `Suggested by AI agents for ${topic === "server" ? "servers" : "storage"}, ${SPONSOR_MONTHS} months`,
        "payment_intent_data[metadata][agents]": topic,
      }),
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
