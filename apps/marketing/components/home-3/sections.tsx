import { AgentWindow } from "./agent-window";
import { PredictBill } from "./bill";
import { CompareCards } from "./compare-cards";
import { Connect } from "./connect";
import { DemoWorkspace, LiveDashboard } from "./demo/live";
import { Engine } from "./engine";
import { Block, Head, Split } from "./kit";
import { links3 } from "./links";
import { PhotoDrop } from "./photo-drop";
import { Problems } from "./problems";
import { UrlConverter } from "@/components/home-2/url-converter";
import { DashboardShot } from "@/components/site/dashboard-shot";
import { FinalCta, SplitHeading } from "@/components/site/shell";
import { StorageStrip } from "@/components/site/storage-strip";
import { Body, Container, H3, TextLink } from "@/components/site/ui";
import { DOCS_URL } from "@openinary/site";

// From /transparency on December 15, 2026.
// ponytail: a snapshot for the length of the homepage test, read getTransparency() in the version that stays.
const proof = [
  ["1,094", "servers installed"],
  ["449", "stars on GitHub"],
  ["22", "contributors"],
  ["45", "releases"],
];

const buckets = [
  ["Connect a bucket", "Paste the endpoint and a key. Amazon S3, Cloudflare R2, Wasabi, Backblaze, or anything that speaks S3."],
  ["It reads in place", "Files are served from where they already are. Nothing is copied, nothing is moved."],
  ["The original stays", "Every new size is a separate file in the cache. Yours stays exactly as you uploaded it."],
];

/** Everything under the hero, shared with the Winkfold landing. The prop only renames what the analytics see. */
export function Home3Sections({ ctaLocation = "home3_footer" }: { ctaLocation?: string }) {
  return (
    <>
      <div className="mx-auto mt-14 max-w-[1400px] px-5 md:mt-20">
        <DemoWorkspace className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <LiveDashboard className="h-[640px] lg:h-[560px] xl:h-[620px]" />
          <AgentWindow className="h-[440px] lg:h-[560px] xl:h-[620px]" opening="thumb" offer={["thumb", "teaser", "sort", "og", "remove", "log"]} />
        </DemoWorkspace>
        <p className="mt-4 text-center text-[13px] leading-5 text-ink-10">This is the real dashboard on sample files. Click anything, nothing is saved.</p>
      </div>

      <Container className="pt-24">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
          {proof.map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse gap-2 border-l border-hair pl-5">
              <dt className="text-[14px] text-ink-10">{label}</dt>
              <dd className="text-[28px] leading-none font-medium tracking-[-0.035em] tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Container>

      <Block>
        <SplitHeading title="What works for ten images breaks at ten thousand." aside="Every design wants its own crop, every browser its own format. The work grows faster than the library." />
        <Problems />
      </Block>

      <Block>
        <SplitHeading title="Your originals never move." aside="Connect the buckets you already have. Openinary reads them where they are.">
          <TextLink href={`${DOCS_URL}/cloud/buckets`}>How buckets connect</TextLink>
        </SplitHeading>
        <div className="stage relative mt-12 aspect-[4/3] overflow-hidden rounded-[24px] sm:aspect-[1200/600]">
          <div className="absolute inset-x-[4%] top-[8%] bottom-0 overflow-hidden rounded-t-xl bg-page">
            <DashboardShot page="buckets" className="aspect-auto h-full bg-[length:175%_auto] bg-left-top sm:aspect-[2400/1500] sm:h-auto sm:bg-cover sm:bg-top" />
            <div aria-hidden className="pointer-events-none absolute inset-0 rounded-t-xl ring-[0.5px] ring-hair ring-inset" />
          </div>
        </div>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {buckets.map(([title, body], i) => (
            <li key={title} className="border-t-[0.5px] border-hair pt-5">
              <span className="font-mono text-[12px] leading-4 text-ink-9">{String(i + 1).padStart(2, "0")}</span>
              <H3 className="mt-2">{title}</H3>
              <Body className="mt-2 max-w-[340px]">{body}</Body>
            </li>
          ))}
        </ol>
        <div className="mt-12">
          <StorageStrip />
        </div>
      </Block>

      <Block id="bill">
        <SplitHeading title="Predict every bill." aside="Storage, new sizes, video minutes, requests. Each has one price. Slide to your month and read the total.">
          <TextLink href={links3.pricing}>See pricing</TextLink>
        </SplitHeading>
        <div className="mt-12">
          <PredictBill />
        </div>
      </Block>

      <Block>
        <Split aside={<Engine />}>
          <Head title="Modern engine. Familiar URLs." more={{ href: `${DOCS_URL}/media-transformations/image-transformations`, label: "Every parameter" }}>
            <p>libvips for images, FFmpeg for video, Cloudflare for the edge. The tools serious media stacks already run on, behind a link you can read out loud.</p>
            <p>The syntax is the one you know from Cloudinary: w_ for width, c_ for crop, f_ for format. The whole engine is on GitHub under AGPL-3.0, and it runs in one container on your own server.</p>
          </Head>
        </Split>
      </Block>

      <Block>
        <Split aside={<UrlConverter />}>
          <Head title={<>No big migration. <br className="max-md:hidden" />One URL at a time.</>} more={{ href: `${DOCS_URL}/migrate-from-cloudinary`, label: "Read the migration guide" }}>
            <p>Copy your files across, then switch one page and leave the rest on Cloudinary. Both keep working while you check.</p>
            <p>Paste one of your links to see what it becomes, and which parts have no equivalent.</p>
          </Head>
        </Split>
      </Block>

      <Block>
        <Split aside={<Connect />}>
          <Head title="Built for developers and their agents." more={{ href: links3.agents, label: "Set up your agent" }}>
            <p>Your agent writes the page. It should be able to place the images too, without you copying links between tabs.</p>
            <p>The MCP server gives it eight tools: list, read, upload, sort, rename and delete files, and get the link to any size. You approve it once, and choose what it may touch.</p>
          </Head>
        </Split>
      </Block>

      <Block>
        <Split aside={<PhotoDrop />}>
          <Head title={<>Try it on your own photo. <br className="max-md:hidden" />No account.</>} more={{ href: links3.playground, label: "Open the playground" }}>
            <p>Drop a picture and compare the weights. Then open the full dashboard and play with every control.</p>
          </Head>
        </Split>
      </Block>

      <Block id="compare">
        <SplitHeading title="Compare Openinary with" aside="What each one does better, what it costs for the same month, and when to pick it over us." />
        <div className="mt-12">
          <CompareCards />
        </div>
      </Block>

      <FinalCta location={ctaLocation} title="Keep every file. Predict every bill." />
    </>
  );
}
