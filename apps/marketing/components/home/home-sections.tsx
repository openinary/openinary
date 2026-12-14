import { DashboardShot } from "@/components/site/dashboard-shot";
import { ProductFilm } from "@/components/site/film";
import { homeFaqs } from "@/components/site/faqs";
import { IllAgents, IllTerminal } from "@/components/site/illustrations";
import { PlanCard, PlanStrip, plans } from "@/components/site/plans";
import { FaqBlock, FinalCta, SplitHeading } from "@/components/site/shell";
import {
  DevLogs,
  DevUploads,
  DevVideo,
  HomeCache,
  HomeCompose,
  HomePrivate,
  HomeSigned,
  HomeSyntax,
  ShopFormats,
} from "@/components/site/solution-tiles";
import { StorageStrip } from "@/components/site/storage-strip";
import { Container, ShotTile } from "@/components/site/ui";

/** A square tile with its picture filling the top and the copy laid over the bottom. */
function OverlayTile({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <article className="stage relative aspect-[6/5] overflow-hidden rounded-[24px]">
      <div aria-hidden className="absolute inset-x-6 top-5 bottom-[38%] grid place-items-center">
        <div className="origin-center scale-100 lg:scale-95 xl:scale-[1.05]">{children}</div>
      </div>
      <div className="absolute inset-x-0 bottom-0 px-6 pb-6">
        <h3 className="text-[16px] leading-6 font-medium tracking-[-0.02em]">{title}</h3>
        <p className="mt-[7px] text-[14px] leading-5 tracking-[-0.01em] text-ink-10">{body}</p>
      </div>
    </article>
  );
}

const steps = [
  {
    title: "Connect a bucket",
    body: "Paste the endpoint and a key of any S3-compatible bucket. 100+ on pay as you go, as many as you like self-hosted.",
  },
  {
    title: "It reads in place",
    body: "Openinary serves the files where they already are. Nothing is copied or moved.",
  },
  {
    title: "Every file gets a URL",
    body: "Resize, crop and convert from the link, cached at the edge after the first request.",
  },
];

/**
 * Everything on the homepage under the hero, shared with landing pages that
 * open on their own hero (/lp/winkfold). The props only rename what the
 * analytics see, so each page's clicks stay apart.
 */
export function HomeSections({
  pricingLocation = "home_pricing",
  ctaLocation = "footer_cta",
  ctaTitle,
}: {
  pricingLocation?: string;
  ctaLocation?: string;
  ctaTitle?: string;
}) {
  return (
    <>
        <section className="pt-8 pb-24">
          <p className="text-center text-[14px] leading-5 tracking-[-0.01em] text-soft">
            Runs on the storage you already pay for, from any provider.
          </p>
          <StorageStrip />
        </section>

        <section className="pt-10 pb-[120px]">
          <Container>
            <SplitHeading title="Every size, every format, from one URL." />
          </Container>
          <Container>
            <ul className="mt-12 grid gap-x-[21px] gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              <ShotTile
                tone="clear"
                shot={<HomeSyntax />}
                title="Cloudinary's URL syntax"
                body="Most links only need a new domain. Your templates and image components keep working."
              />
              <ShotTile
                tone="dusk"
                shot={<DevVideo />}
                title="Video on request"
                body="Transcode, trim and thumbnail from the URL, with an honest ETA while the job runs."
              />
              <ShotTile
                tone="haze"
                shot={<HomeCache />}
                title="Cached at the edge"
                body="After the first request every variant is served from the CDN in milliseconds. Nothing to set up."
              />
              <ShotTile
                tone="clear"
                shot={<DevUploads />}
                title="Drop-in uploader"
                body="A React component and a hook that upload straight to your bucket, with progress and retries."
              />
              <ShotTile
                tone="dusk"
                shot={<ShopFormats />}
                title="The best format, per browser"
                body="AVIF, WebP or JPEG picked from what each browser accepts, behind the same URL."
              />
              <ShotTile
                tone="haze"
                shot={<IllAgents />}
                title="API keys and an MCP server"
                body="One key per service, or connect your agent: Claude, Cursor or Codex upload and transform for you."
              />
            </ul>
          </Container>
        </section>

        <section className="pt-6 pb-[120px]">
          <Container>
            <SplitHeading title="Keep your files in your own bucket." />
          </Container>
          <div className="shell relative isolate mt-10 aspect-[4/3] overflow-hidden rounded-2xl border-[0.5px] border-line bg-linear-to-b from-surface to-page sm:aspect-[1200/600]">
            <div aria-hidden className="pointer-events-none absolute top-[20%] left-1/2 -z-10 h-[36.7%] w-[141.7%] -translate-x-1/2 -translate-y-1/2 rotate-[8deg] rounded-[50%] bg-brand-600/30 blur-[40px]" />
            <div aria-hidden className="pointer-events-none absolute top-[20%] left-1/2 -z-10 h-[8.3%] w-[125%] -translate-x-1/2 -translate-y-1/2 rotate-[8deg] rounded-[50%] bg-brand-300/25 blur-[17px]" />
            <div className="absolute inset-x-[4%] top-[8%] bottom-0 overflow-hidden rounded-t-xl bg-page shadow-[0_8px_24px_-8px_rgb(0_0_0/0.3)]">
              {/* Mobile: zoomed on the top left so the table reads and fills the frame. */}
              <DashboardShot page="buckets" className="aspect-auto h-full bg-[length:175%_auto] bg-left-top sm:aspect-[2400/1500] sm:h-auto sm:bg-cover sm:bg-top" />
              <div aria-hidden className="pointer-events-none absolute inset-0 rounded-t-xl ring-[0.5px] ring-hair ring-inset" />
            </div>
          </div>
          <ol className="shell mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} className="border-t-[0.5px] border-hair pt-5">
                <span className="font-mono text-[12px] leading-4 text-ink-9">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-2 text-[16px] leading-6 font-medium tracking-[-0.015em]">{step.title}</h3>
                <p className="mt-2 max-w-[340px] text-[14px] leading-[22px] tracking-[-0.005em] text-ink-10">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="pb-[120px]">
          <Container>
            <SplitHeading title="Open source, so you can always leave." />
          </Container>
          <div className="shell mt-10 grid gap-[21px] sm:grid-cols-2 lg:grid-cols-3">
            <OverlayTile title="One command to self-host" body="The CLI asks three questions, writes your secrets and starts the container.">
              <IllTerminal />
            </OverlayTile>
            <OverlayTile title="Read every line" body="The compose file you run is the one in the repo. Nothing hidden behind a licence key.">
              <HomeCompose />
            </OverlayTile>
            <OverlayTile title="Signed URLs, self-hosted" body="Private files only open with a link your backend signed. Change one parameter and it stops working.">
              <HomeSigned />
            </OverlayTile>
            <OverlayTile title="Private files" body="Kept out of the public URL space and served with their exact type, checked by their bytes.">
              <HomePrivate />
            </OverlayTile>
            <OverlayTile title="Delivery logs" body="Every request charted by the hour and kept for a year, with recent video jobs alongside.">
              <DevLogs />
            </OverlayTile>
            <OverlayTile title="Watch it work" body="The product film: one image changed from the URL, start to finish.">
              <ProductFilm className="w-[240px] overflow-hidden rounded-xl" />
            </OverlayTile>
          </div>
        </section>

        <section>
          <Container>
            <SplitHeading title="Pay only for what you serve." />
          </Container>
          <Container className="mt-12 grid gap-3 md:grid-cols-3">
            {plans.map((plan) => (
              <PlanCard key={plan.name} plan={plan} location={pricingLocation} />
            ))}
          </Container>
          <Container className="mt-3">
            <PlanStrip location={pricingLocation} />
          </Container>
        </section>

        <FaqBlock
          title={
            <>
              Before you <br className="max-md:hidden" />
              switch.
            </>
          }
          faqs={homeFaqs}
        />

        <FinalCta location={ctaLocation} {...(ctaTitle ? { title: ctaTitle } : {})} />
    </>
  );
}
