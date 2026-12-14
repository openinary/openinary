import type { Metadata } from "next";

import { HomeSections } from "@/components/home/home-sections";
import { SiteShell } from "@/components/site/shell";
import { LetterHero } from "@/components/winkfold/letter-hero";

/**
 * What visitors from Winkfold see. Served at /?utm_source=winkfold through a
 * rewrite in next.config.ts, so the link on their site stays as it is; the
 * address bar keeps "/" and so does PostHog's $pathname.
 */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: { index: false, follow: true },
};

export default function WinkfoldLanding() {
  return (
    <SiteShell>
      <LetterHero />
      <div className="mt-16">
        <HomeSections pricingLocation="winkfold_pricing" ctaLocation="winkfold_footer_cta" ctaTitle="Welcome aboard, Winkfold." />
      </div>
    </SiteShell>
  );
}
