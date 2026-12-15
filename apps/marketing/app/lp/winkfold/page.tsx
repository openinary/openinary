import type { Metadata } from "next";

import { HomeSections } from "@/components/home/home-sections";
import { SiteShell } from "@/components/site/shell";
import { LetterHero } from "@/components/winkfold/letter-hero";

/**
 * What visitors from Winkfold see when the homepage test (lib/homepage-test.ts)
 * gives them the current homepage; the other two versions put the same opener
 * over their own sections (app/home-2/winkfold, app/home-3/winkfold). Served
 * at /?utm_source=winkfold through a rewrite, so the link on their site stays as it is; the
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
