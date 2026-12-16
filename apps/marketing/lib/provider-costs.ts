import pricing from "@/data/pricing.json";
import prices from "@/data/provider-prices.json";
import { bandwidthGb, openinaryCloudCost } from "@/lib/pricing";

export { openinaryCloudCost };

/** One month of images: what is delivered, kept and newly made. */
export type Month = { deliveredGb: number; storedGb: number; newVersions: number };
/** `usd` null: past the plans the provider sells online. `partial`: transformations are billed on top. */
export type Quote = { slug: string; name: string; plan: string; usd: number | null; partial?: boolean };

/** CDN requests for a delivered volume, at the average file size the site assumes. */
export const requestsFor = (gb: number) => Math.round(gb / bandwidthGb(1));

export const ourCost = (m: Month) =>
  openinaryCloudCost({ storageGb: m.storedGb, transformations: m.newVersions, videoMinutes: 0, cdnRequests: requestsFor(m.deliveredGb) }).monthlyUsd;

type Metered = { name: string; usd: number; bandwidthGb: number; storageGb: number; extraBandwidthUsd: number; extraStorageUsd: number };
/** The plan that costs least for this month, extra usage included. */
function cheapest(plans: Metered[], m: Month) {
  return plans
    .map((p) => ({
      plan: p.name,
      usd: p.usd + Math.max(0, m.deliveredGb - p.bandwidthGb) * p.extraBandwidthUsd + Math.max(0, m.storedGb - p.storageGb) * p.extraStorageUsd,
    }))
    .sort((a, b) => a.usd - b.usd)[0]!;
}

/**
 * What the same month costs elsewhere. Every unknown is left out in the other
 * side's favour: imgix and Uploadcare also meter transformations, which their
 * pricing pages don't turn into a rate we can apply.
 */
export function quotes(m: Month): Quote[] {
  const { creditBuys, plans } = pricing.cloudinary;
  const credits = m.deliveredGb / creditBuys.bandwidthGb + m.storedGb / creditBuys.storageGb + m.newVersions / creditBuys.transformations;
  const cloudinary = plans.find((p) => credits <= p.credits);

  const free = prices.imagekit.free;
  const imagekit = m.deliveredGb <= free.bandwidthGb && m.storedGb <= free.storageGb ? { plan: "Free", usd: 0 } : cheapest(prices.imagekit.plans, m);

  const imgixCredits = m.storedGb * prices.imgix.creditsPerStorageGb + m.deliveredGb * prices.imgix.creditsPerBandwidthGb;
  const imgix = prices.imgix.plans.find((p) => imgixCredits <= p.credits);

  return [
    { slug: "cloudinary", name: "Cloudinary", plan: cloudinary?.name ?? "Enterprise", usd: cloudinary?.monthlyUsd ?? null },
    { slug: "uploadcare", name: "Uploadcare", partial: true, ...cheapest(prices.uploadcare.plans, m) },
    { slug: "imagekit", name: "ImageKit", ...imagekit },
    { slug: "imgix", name: "imgix", partial: true, plan: imgix?.name ?? "Enterprise", usd: imgix ? imgix.yearlyUsd / 12 : null },
  ];
}
