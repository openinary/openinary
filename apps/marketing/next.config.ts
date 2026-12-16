import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

import { homeRewrites } from "./lib/homepage-test";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Workspace package shipped as TypeScript source, no build step.
  transpilePackages: ["@openinary/site"],
  images: {
    // Optimized images (/_next/image) had no Cache-Control header on Cloudflare
    minimumCacheTTL: 31536000,
    // Next only serves qualities on this list and 400s the rest, so anything
    // an <Image quality> asks for has to be declared here. 75 is the default
    // the rest of the site relies on; 88 is for UI shots, where text smears
    // at 75.
    qualities: [75, 88],
  },
  // The figures moved to /sponsors.
  async redirects() {
    return [{ source: "/transparency", destination: "/sponsors", permanent: true }];
  },
  // PostHog reverse proxy — the site's own worker proxies /ingest/* to PostHog EU
  // so ad blockers don't see posthog.com domains
  async rewrites() {
    return {
      // Before the pages, or "/" itself would answer first.
      beforeFiles: homeRewrites,
      afterFiles: [
        {
          source: "/ingest/static/:path*",
          destination: "https://eu-assets.i.posthog.com/static/:path*",
        },
        {
          source: "/ingest/array/:path*",
          destination: "https://eu-assets.i.posthog.com/array/:path*",
        },
        {
          source: "/ingest/:path*",
          destination: "https://eu.i.posthog.com/:path*",
        },
      ],
    };
  },
  // public/_headers only reaches static assets; Worker-rendered HTML gets these.
  // ponytail: no Content-Security-Policy, Next's inline scripts would need nonces.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      // The live dashboard (cloud-web's demo build) is an iframe of this site.
      { source: "/demo/:path*", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
    ];
  },
  // PostHog API calls use trailing slashes; without this Next redirects them
  skipTrailingSlashRedirect: true,
};

export default nextConfig;

initOpenNextCloudflareForDev();
