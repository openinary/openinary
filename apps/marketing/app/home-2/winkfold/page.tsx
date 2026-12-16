import type { Metadata } from "next";

import { Home2Sections } from "@/components/home-2/sections";
import { LetterHero } from "@/components/winkfold/letter-hero";

/** The Winkfold landing (app/lp/winkfold) with the marketing version under its opener. */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: { index: false, follow: true },
};

export default function WinkfoldHome2() {
  return (
    <>
      <LetterHero />
      <Home2Sections plansLocation="winkfold_pricing" ctaLocation="winkfold_footer_cta" />
    </>
  );
}
