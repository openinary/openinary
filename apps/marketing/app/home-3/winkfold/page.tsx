import type { Metadata } from "next";

import { Home3Sections } from "@/components/home-3/sections";
import { LetterHero } from "@/components/winkfold/letter-hero";

/** The Winkfold landing (app/lp/winkfold) with the developer version under its opener. */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: { index: false, follow: true },
};

export default function WinkfoldHome3() {
  return (
    <>
      <LetterHero />
      <Home3Sections ctaLocation="winkfold_footer_cta" />
    </>
  );
}
