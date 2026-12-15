import pricing from "@/data/pricing.json";
import { bandwidthGb, openinaryCloudCost, type Usage } from "@/lib/pricing";

const n = (v: number) => v.toLocaleString("en-US");

/** The same month on both bills, line by line. */
export function billRows(usage: Usage) {
  const buys = pricing.cloudinary.creditBuys;
  const ours = openinaryCloudCost(usage).lines;
  const cost = (label: RegExp) => ours.find((l) => label.test(l.label))?.usd ?? 0;
  return [
    { what: "Storage", amount: `${n(usage.storageGb)} GB`, credits: usage.storageGb / buys.storageGb, usd: cost(/storage/i) },
    { what: "Transformations", amount: n(usage.transformations), credits: usage.transformations / buys.transformations, usd: cost(/transform/i) },
    { what: "Video", amount: `${n(usage.videoMinutes)} min`, credits: usage.videoMinutes / buys.videoMinutes, usd: cost(/video/i) },
    { what: "Delivery", amount: `${n(usage.cdnRequests)} requests`, credits: bandwidthGb(usage.cdnRequests) / buys.bandwidthGb, usd: cost(/cdn/i) },
  ];
}
