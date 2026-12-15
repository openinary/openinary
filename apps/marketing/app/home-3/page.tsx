import type { Metadata } from "next";

import { Cta } from "@/components/home-3/kit";
import { Home3Sections } from "@/components/home-3/sections";
import { AgentPrompt } from "@/components/site/agent-prompt";
import { PageHero } from "@/components/site/shell";

/** Indexed as the homepage, which it is for whoever the homepage test sends here. */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

export default function Home3() {
  return (
    <>
      <PageHero
        title={
          <>
            The open-source <br className="max-sm:hidden" />
            media platform.
          </>
        }
        lede="Store, resize and deliver images and video from one URL. Use it from a dashboard, from your code, or let your agent do it."
        location="home3_hero"
        actions={<Cta location="home3_hero" />}
        note={<AgentPrompt surface="home3_hero" prompt="evaluate" />}
        shot
      >
        <p className="mt-3 text-[13px] leading-5 text-soft">Free plan, no card required</p>
      </PageHero>

      <Home3Sections />
    </>
  );
}
