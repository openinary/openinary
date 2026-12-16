// A paid sponsor shows for three months, a refunded or hidden one doesn't, and nothing a sponsor
// types can reach a visitor as a script, a foreign fetch or broken markup.
// Run: pnpm --filter marketing test
import assert from "node:assert/strict";

import { getLogo, getSponsors, imageType, readmeSvg, sponsorUrl, startCheckout, toSponsors } from "../lib/sponsors.ts";

const meta = { placement: "founding-sponsor", name: "Acme", url: "https://acme.dev/", tagline: "Hosting", logo: "https://files.stripe.com/links/x" };
const now = Date.UTC(2026, 11, 16) / 1000;
const pay = (id, paidAt, extra = {}, rest = {}) => ({
  id,
  status: "succeeded",
  latest_charge: { created: paidAt, refunded: false },
  metadata: { ...meta, ...extra },
  ...rest,
});

assert.deepEqual(
  toSponsors([
    pay("today", now),
    pay("last-day", Date.UTC(2026, 8, 17) / 1000),
    pay("over", Date.UTC(2026, 8, 16) / 1000),
    pay("refunded", now, {}, { latest_charge: { created: now, refunded: true } }),
    pay("unpaid", now, {}, { status: "requires_payment_method", latest_charge: null }),
    pay("hidden", now, { hidden: "1" }),
    pay("other", now, { placement: "cloud" }),
    pay("bad-url", now, { url: "javascript:alert(1)" }),
  ], now * 1000).map((s) => s.id),
  ["last-day", "today"],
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
  if (String(url).includes("/payment_intents/search")) return Response.json({ data: active });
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
assert.equal(sent.get("line_items[0][price_data][unit_amount]"), "4900");
assert.equal(sent.get("mode"), "payment");
const metadata = Object.fromEntries([...sent].flatMap(([k, v]) => (k.startsWith("payment_intent_data[metadata]") ? [[k.slice(30, -1), v]] : [])));
assert.equal(toSponsors([pay("new", Date.now() / 1000, metadata)])[0]?.name, "Acme");

assert.ok("error" in (await startCheckout({ ...input, logo: new File(["<svg/>"], "a.png") }, "")));
active = ["a", "b", "c"].map((id) => pay(id, Date.now() / 1000));
assert.ok("error" in (await startCheckout(input, "")), "a fourth sponsor is refused before paying");
console.log("sponsors-check: ok");
