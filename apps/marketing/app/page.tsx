import type { Metadata } from "next";

import { AgentPrompt } from "@/components/site/agent-prompt";
import { HeroShot } from "@/components/site/dashboard-shot";
import { homeFaqs } from "@/components/site/faqs";
import { HomeSections } from "@/components/home/home-sections";
import { APP_URL, SITE_URL } from "@openinary/site";
import { PageHero, SiteShell } from "@/components/site/shell";
import { ProofLine } from "@/components/site/proof-line";
import { StartButtons } from "@/components/site/ui";
import { freeLines } from "@/lib/pricing";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Openinary",
      url: SITE_URL,
      logo: `${SITE_URL}/logo.svg`,
      sameAs: [
        "https://github.com/openinary",
        "https://openalternative.co/openinary",
        "https://www.npmjs.com/package/create-openinary",
      ],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@openinary.dev",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Openinary",
      url: SITE_URL,
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      name: "Openinary",
      url: SITE_URL,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Linux, macOS, Windows (Docker)",
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
      publisher: { "@id": `${SITE_URL}/#organization` },
      offers: {
        "@type": "Offer",
        name: "Openinary Cloud free plan",
        price: "0",
        priceCurrency: "USD",
        url: APP_URL,
        description: `${freeLines.join(", ")}, no credit card required.`,
      },
    },
    {
      "@type": "FAQPage",
      mainEntity: homeFaqs.map(({ question, text }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text },
      })),
    },
  ],
};

export default function Home() {
  return (
    <SiteShell>
      <script
        type="application/ld+json"
        // Escape "<" so no string in the data can close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      <PageHero
        title={
          <>
            The <span className="whitespace-nowrap">open-source</span> <br className="hidden lg:block" />
            Cloudinary alternative.
          </>
        }
        // On a phone the hero keeps one sentence, one button and the agent
        // line next to it; the rest is a scroll away.
        lede={
          <>
            Resize, convert and deliver images and video from the URL.
            <span className="max-sm:hidden"> Cloudinary&apos;s URL syntax, without the credits.</span>
          </>
        }
        actions={<StartButtons location="hero" secondaryClassName="max-sm:hidden" />}
        location="hero"
        shot
        note={<AgentPrompt surface="marketing_hero" prompt="evaluate" />}
      >
        <ProofLine />
      </PageHero>

      <HeroShot />

      <HomeSections />
    </SiteShell>
  );
}
