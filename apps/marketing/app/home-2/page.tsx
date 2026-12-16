import type { Metadata } from "next";

import { Lead, Title } from "@/components/home-2/kit";
import { Home2Sections } from "@/components/home-2/sections";
import { Container, StartButtons } from "@/components/site/ui";

/** Indexed as the homepage, which it is for whoever the homepage test sends here. */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

// From /transparency on December 15, 2026.
// ponytail: a snapshot for the length of the homepage test, read getTransparency() in the version that stays.
const proof = [
  ["1,094", "servers installed"],
  ["449", "stars on GitHub"],
  ["22", "contributors"],
  ["45", "releases"],
];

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

        <dl className="mt-20 grid w-full max-w-[900px] grid-cols-2 gap-x-6 gap-y-10 md:mt-28 md:grid-cols-4">
          {proof.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse gap-2">
              <dt className="text-[14px] text-ink-10">{label}</dt>
              <dd className="text-[28px] leading-none font-medium tracking-[-0.035em] tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Container>

      <Home2Sections />
    </>
  );
}
