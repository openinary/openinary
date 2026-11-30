/**
 * Plan names and figures for the docs, read off @openinary/plans (the catalog
 * the site, the dashboard and the server read), so no page types a price,
 * allowance or cap by hand. Pages use them through <Plan f="..." /> and
 * <PlanTable /> (src/components.ts); astro.config.ts renders the same two in
 * the Markdown versions.
 */
import { creditBuys, FEATURES, formatAmount, formatPrice, PLANS, UPGRADE_PLAN } from "@openinary/plans";

type Feature = (typeof FEATURES)[number];

const free = PLANS.free;
const paid = PLANS[UPGRADE_PLAN.id];
const feature = (id: Feature["id"]) => FEATURES.find((f) => f.id === id)!;
const storage = feature("storage_mb");
const buys = (f: Feature) => formatAmount(f, creditBuys(f));

export const planFigures = {
  free: free.name,
  paid: paid.name,
  paidMinimum: `$${paid.monthlyUsd}`,
  paidIncluded: `$${paid.creditUsd}`,
  freeBuckets: String(free.buckets),
  paidBuckets: String(paid.buckets),
  freeStorage: formatAmount(storage, storage.free),
  storagePrice: `$${storage.price.usd.toFixed(2)} per GB per month`,
  storageBuys: buys(storage),
  imageBuys: buys(feature("image_transformations")),
  videoBuysMinutes: (creditBuys(feature("video_processing_seconds")) / 60).toLocaleString("en-US"),
  cdnBuys: buys(feature("cdn_requests")),
};

export function planFigure(name: string): string {
  if (!(name in planFigures)) throw new Error(`<Plan f="${name}" />: no such figure in src/lib/plans.ts`);
  return planFigures[name as keyof typeof planFigures];
}

/** Free's monthly allowance and the paid plan's price for each resource, then the caps. */
export const planTable = {
  head: ["", `${free.name} (included per month)`, `${paid.name} (price)`],
  rows: [
    ...FEATURES.map((f) => [f.label, formatAmount(f, f.free), formatPrice(f)]),
    ["Buckets", String(free.buckets), String(paid.buckets)],
    ["Team members", String(free.seats), String(paid.seats)],
  ],
};

export function planTableMarkdown(): string {
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return `${[line(planTable.head), line(planTable.head.map(() => "---")), ...planTable.rows.map(line)].join("\n")}\n`;
}
