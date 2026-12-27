import type { Metadata } from "next";

import { Lead, Title } from "@/components/home-2/kit";
import { Home2Sections } from "@/components/home-2/sections";
import { ProofStats } from "@/components/site/proof-stats";
import { Container, StartButtons } from "@/components/site/ui";

/** Indexed as the homepage, which it is for whoever the homepage test sends here. */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

export default function Home2() {
  return (
    <>
      <Container className="relative flex flex-col items-center pt-20 text-center md:pt-28">
        <Title as="h1" muted="Keep your URL syntax." className="max-w-[960px]">
          Cut your Cloudinary bill.
        </Title>
        <Lead className="mt-6 mb-9 max-w-[540px]">
          Openinary resizes, converts and delivers your images and video from the URL. Change the domain, keep the parameters, pay for what you use.
        </Lead>
        <StartButtons
          location="home2_hero"
          secondary={{ href: "#playground", label: "Try the dashboard", event: "playground_clicked" }}
          className="justify-center"
        />
        <p className="mt-3 text-[13px] leading-5 text-soft">Free plan, no card required</p>

        <ProofStats className="mt-20 w-full max-w-[900px] md:mt-28" />
      </Container>

      <Home2Sections />
    </>
  );
}
