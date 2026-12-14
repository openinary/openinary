import { ProductFilm } from "@/components/site/film";
import { ProofLine } from "@/components/site/proof-line";
import { Container, H1, StartButtons } from "@/components/site/ui";
import { REPO_URL } from "@openinary/site";

import { Lockup } from "./partner";

/**
 * The Winkfold landing's opener: both logos, then a short signed note from
 * the founder beside the product film. Personal rather than corporate, which
 * fits a product one person builds.
 */
export function LetterHero() {
  return (
    <Container className="pt-12 md:pt-16">
      <div className="flex justify-center">
        <Lockup className="text-[20px] sm:text-[24px]" />
      </div>
      <H1 className="mx-auto mt-8 max-w-[920px] text-center text-balance">
        Cloudinary, but <span className="whitespace-nowrap">open source</span> and{" "}
        <span className="whitespace-nowrap">self-hostable.</span>
      </H1>

      <div className="mt-12 grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
        <div className="min-w-0">
          <ProductFilm className="w-full overflow-hidden rounded-2xl shadow-[0_8px_24px_-8px_rgb(0_0_0/0.3)]" />
        </div>

        <figure className="stage rounded-[24px] p-6 text-left sm:p-7">
          <blockquote className="space-y-3 text-[15px] leading-6 tracking-[-0.01em] text-ink-11">
            <p className="text-ink-12">Hi, and welcome from Winkfold.</p>
            <p>
              I&apos;m Florian, and I build Openinary on my own. Openinary is the title sponsor of Winkfold from
              December to March, so you may see it around.
            </p>
            <p>
              Openinary resizes, crops and converts your images and video from their URL, straight from your own
              bucket. It&apos;s open source, and it speaks Cloudinary&apos;s URL syntax.
            </p>
            <p>Try the free plan. If anything is unclear, ask me on GitHub, I read every thread.</p>
          </blockquote>
          <figcaption className="mt-5 flex items-center gap-3 border-t-[0.5px] border-hair pt-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/team/florian.png"
              alt=""
              width={36}
              height={36}
              className="size-9 shrink-0 rounded-full object-cover ring-[0.5px] ring-hair"
            />
            <span className="text-[13px] leading-5">
              <span className="block font-medium text-ink-12">Florian Heysen</span>
              <span className="text-ink-10">Founder of Openinary</span>
            </span>
          </figcaption>
        </figure>
      </div>

      <div className="mt-10 flex flex-col items-center">
        <StartButtons
          location="winkfold_letter"
          secondary={{
            href: `${REPO_URL}/discussions`,
            label: "Ask me on GitHub",
            event: "github_discussions_clicked",
          }}
          className="justify-center"
        />
        <ProofLine />
      </div>
    </Container>
  );
}
