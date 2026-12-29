import type { MetadataRoute } from "next";

import { solutions } from "@/components/site/solutions-data";
import competitorsData from "@/data/competitors.json";
import { SITE_URL } from "@openinary/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    "/features",
    "/pricing",
    "/cloudinary-url-converter",
    ...solutions.map((s) => `/solutions/${s.slug}`),
    "/changelog",
    "/security",
    "/open-source",
    "/sponsors",
    "/status",
    "/compare",
    ...Object.keys(competitorsData.competitors).map((slug) => `/compare/${slug}`),
    "/legal",
    "/terms",
    "/privacy",
  ].map((path) => ({ url: `${SITE_URL}${path}` }));
}
