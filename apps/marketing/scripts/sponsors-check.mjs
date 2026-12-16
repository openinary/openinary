// A paid sponsor shows, an ended or hidden one doesn't, and nothing a sponsor
// types can reach a visitor as a script, a foreign fetch or broken markup.
// Run: pnpm --filter marketing test
import assert from "node:assert/strict";

import { getLogo, getSponsors, imageType, readmeSvg, sponsorUrl, startCheckout, toSponsors } from "../lib/sponsors.ts";

const meta = { placement: "founding-sponsor", name: "Acme", url: "https://acme.dev/", tagline: "Hosting", logo: "https://files.stripe.com/links/x" };
const sub = (id, status, created, extra = {}) => ({ id, status, created, metadata: { ...meta, ...extra } });

assert.deepEqual(
  toSponsors([
    sub("late", "active", 3),
    sub("retrying", "past_due", 2),
    sub("ended", "canceled", 1),
    sub("unpaid", "incomplete", 1),
    sub("hidden", "active", 1, { hidden: "1" }),
    sub("other", "active", 1, { placement: "cloud" }),
    sub("bad-url", "active", 1, { url: "javascript:alert(1)" }),
  ]).map((s) => s.id),
  ["retrying", "late"],
);

assert.equal(sponsorUrl("acme.dev"), "https://acme.dev/?utm_source=openinary");
assert.equal(sponsorUrl("https://acme.dev/?utm_source=mine"), "https://acme.dev/?utm_source=mine");
for (const bad of ["", "http://acme.dev", "javascript:alert(1)", "https://localhost", "https://a:b@acme.dev"]) assert.equal(sponsorUrl(bad), null, bad);

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
assert.equal(imageType(png), "image/png");
assert.equal(imageType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
assert.ok(!readmeSvg([{ name: `<script>"&`, logo: null }]).includes("<script>"));

// Without a key nothing is called; with one, checkout carries the metadata the list reads back.
const calls = [];
let active = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), body: init?.body });
  if (String(url).includes("/subscriptions/search")) return Response.json({ data: active });
  if (String(url).endsWith("/v1/files")) return Response.json({ links: { data: [{ url: meta.logo }] } });
  return Response.json({ url: "https://checkout.stripe.com/c/pay/x" });
};
assert.deepEqual(await getSponsors(), []);
assert.equal(await getLogo({ logo: "https://evil.example/x.png" }), null);
assert.equal(calls.length, 0);

process.env.STRIPE_SECRET_KEY = "test";
const input = { name: "Acme", url: "acme.dev", tagline: "Hosting", logo: new File([png], "a.png") };
assert.deepEqual(await startCheckout(input, "https://openinary.dev"), { url: "https://checkout.stripe.com/c/pay/x" });
const sent = calls.at(-1).body;
assert.equal(sent.get("line_items[0][price_data][unit_amount]"), "5000");
const metadata = Object.fromEntries([...sent].flatMap(([k, v]) => (k.startsWith("subscription_data[metadata]") ? [[k.slice(28, -1), v]] : [])));
assert.equal(toSponsors([{ id: "new", status: "active", created: 1, metadata }])[0]?.name, "Acme");

assert.ok("error" in (await startCheckout({ ...input, logo: new File(["<svg/>"], "a.png") }, "")));
active = [sub("a", "active", 1), sub("b", "active", 2), sub("c", "active", 3)];
assert.ok("error" in (await startCheckout(input, "")), "a fourth sponsor is refused before paying");
console.log("sponsors-check: ok");
