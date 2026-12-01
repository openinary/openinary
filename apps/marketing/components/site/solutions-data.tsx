import { AgenciesShot, DevelopersShot, EcommerceShot, StartupsShot } from "@/components/site/solution-shots";
import {
  AgencyKeys,
  AgencyReport,
  AgencySyntax,
  AgencyUploader,
  DevLogs,
  DevSizes,
  DevUploads,
  DevVideo,
  ShopFormats,
  ShopImport,
  ShopPad,
  ShopVideo,
  StartupFree,
  StartupInHouse,
  StartupUrls,
  StartupUsage,
} from "@/components/site/solution-tiles";
import type { Faq } from "@/components/site/shell";
import { ArrowRight } from "lucide-react";

import { AgentPrompt } from "@/components/site/agent-prompt";
import { TalkToUs } from "@/components/site/enterprise-form";
import { ButtonLink, type SkyTone } from "@/components/site/ui";
import { DOCS_URL } from "@openinary/site";
import { cloudinaryCost, openinaryCloudCost, paidPlan, usageForPlan } from "@/lib/pricing";

/**
 * Content for /solutions/[slug]. One template, four audiences: who it's for,
 * the promise, the product doing it, four tiles, three steps to switch, the
 * doubts that audience has, and the ask.
 */

export type Solution = {
  slug: string;
  metaTitle: string;
  metaDescription: string;
  /** Who the page is for, the small line above the title. */
  audience: string;
  title: React.ReactNode;
  lede: string;
  /**
   * What this reader does next, besides Start for free: the hero's second
   * button and the line under it, the way to ask under the FAQ, and the
   * closing block's second button. `install` keeps the self-host command
   * under the closing buttons.
   */
  next: {
    hero: React.ReactNode;
    heroNote?: React.ReactNode;
    ask?: React.ReactNode;
    final: React.ReactNode;
    install?: boolean;
  };
  hero: React.ReactNode;
  heroTone: SkyTone;
  section: string;
  cards: {
    tone: SkyTone;
    shot: React.ReactNode;
    title: string;
    body: string;
    checks: string[];
  }[];
  steps: { title: string; body: string }[];
  faqs: Faq[];
  cta: string;
};

const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
const plusUsage = usageForPlan("plus");
const plusRival = cloudinaryCost(plusUsage);
const plusOurs = openinaryCloudCost(plusUsage);
const min = `$${paidPlan.monthlyUsd}`;

const overFree = {
  question: "What happens when I go past the free plan?",
  answer: `Requests past the monthly allowance return 402 until it resets, so you are never billed by surprise. Turn on pay as you go and they keep serving: ${min} a month minimum, which covers the first ${min} of usage, then each unit at its published price.`,
};

export const solutions: Solution[] = [
  {
    slug: "developers",
    metaTitle: "Image and video API for developers",
    metaDescription:
      "Resize, crop and convert images and video from the URL, cached at the edge. Uploads, a React uploader and an MCP server for your agent. Open source, free plan, no card.",
    audience: "For developers",
    title: "Every image size from one URL.",
    lede: "Put the size, crop and format in the URL. Openinary makes the file, caches it and serves it.",
    next: {
      hero: (
        <ButtonLink href={`${DOCS_URL}/cloud/agent-setup`} variant="secondary" data-track-event="mcp_clicked" data-track-prop-location="solution_developers_hero">
          Connect the MCP
        </ButtonLink>
      ),
      heroNote: <AgentPrompt surface="solution_developers" />,
      final: (
        <ButtonLink href={`${DOCS_URL}/cloud/agent-setup`} variant="secondary" data-track-event="mcp_clicked" data-track-prop-location="solution_developers_cta">
          Connect the MCP
        </ButtonLink>
      ),
      install: true,
    },
    heroTone: "clear",
    hero: <DevelopersShot />,
    section: "The pipeline you don't have to build.",
    cards: [
      {
        tone: "clear",
        shot: <DevUploads />,
        title: "Uploads from anywhere",
        body: "From your server with an API key, or straight from the browser with a short-lived signature.",
        checks: ["Checked by their bytes, not their extension", "A React uploader and hook, ready to drop in", "Folders, moves and renames over the API"],
      },
      {
        tone: "haze",
        shot: <DevSizes />,
        title: "Every size from the URL",
        body: "The first request makes the file. Every one after is a cache hit.",
        checks: ["Crop on faces with g_face", "f_auto and q_auto pick format and weight", "Overlays, effects and borders"],
      },
      {
        tone: "ocean",
        shot: <DevVideo />,
        title: "Video on the same URLs",
        body: "A video still encoding answers 202 with its progress and a Retry-After, so your player knows when to ask again.",
        checks: ["Trim with so_ and eo_", "MP4 and WebM output", "Thumbnails from any frame"],
      },
      {
        tone: "dusk",
        shot: <DevLogs />,
        title: "Every delivery logged",
        body: "Charted by the hour, so a broken image is a search away.",
        checks: ["Hourly counts kept for a year", "Failure rate at a glance", "The latest 500 deliveries in full"],
      },
    ],
    steps: [
      { title: "Create an API key", body: "Sign up on the free plan, no card, and make a key from the dashboard." },
      { title: "Upload a file", body: "Over the API, with the React uploader, or let Claude, Cursor or Codex do it through the MCP server." },
      { title: "Put the URL in your markup", body: "Add w_, c_ and f_auto to the path. That is the whole integration." },
    ],
    faqs: [
      {
        question: "Can my AI agent set it up?",
        answer: (
          <>
            Yes. Connect Claude Code, Cursor, Codex or any MCP client to Openinary Cloud and it can upload, list and
            transform your files. See the <a href={`${DOCS_URL}/cloud/agent-setup`}>agent setup guide</a>.
          </>
        ),
      },
      {
        question: "Which frameworks does it work with?",
        answer: (
          <>
            Anything that renders an image URL. There are guides for <a href={`${DOCS_URL}/guides/integrate/nextjs`}>Next.js</a>{" "}
            and <a href={`${DOCS_URL}/guides/integrate/react`}>React</a>, and a drop-in uploader for the browser.
          </>
        ),
      },
      {
        question: "What does it run on?",
        answer:
          "A Hono API on Node.js, libvips through sharp for images, FFmpeg for video and SQLite for auth and jobs. Self-hosted, that is one container pointed at a bucket.",
      },
      overFree,
    ],
    cta: "Resize your first image.",
  },
  {
    slug: "startups",
    metaTitle: "Cloudinary alternative for startups",
    metaDescription: `Image and video transformations and delivery with a free plan, then ${min} a month minimum and published unit prices. No credits, no plan jumps, and an open-source engine you can take in-house.`,
    audience: "For startups",
    title: "Pay for what you serve, nothing more.",
    lede: `A free plan with no card. Then ${min} a month minimum and each unit at its published price.`,
    next: {
      hero: (
        <ButtonLink href="/pricing#calculator" variant="secondary" data-track-event="pricing_calculator_clicked" data-track-prop-location="solution_startups_hero">
          Compare your costs
        </ButtonLink>
      ),
      ask: (
        <a href="mailto:hello@openinary.dev" className="eyebrow-link mt-4" data-track-event="email_clicked" data-track-prop-location="solution_startups_faq">
          Email us your numbers
          <ArrowRight aria-hidden className="size-3.5" />
        </a>
      ),
      final: (
        <ButtonLink href="/pricing#calculator" variant="secondary" data-track-event="pricing_calculator_clicked" data-track-prop-location="solution_startups_cta">
          Compare your costs
        </ButtonLink>
      ),
    },
    heroTone: "dawn",
    hero: (
      <StartupsShot
        rival={{ plan: plusRival.planName ?? "Plus", usd: usd(plusRival.monthlyUsd) }}
        ours={{ plan: plusOurs.planName ?? "Cloud", usd: usd(plusOurs.monthlyUsd) }}
      />
    ),
    section: "Cheap to start, and still cheap when you grow.",
    cards: [
      {
        tone: "clear",
        shot: <StartupFree />,
        title: "A real free plan",
        body: "Storage, transformations, video and CDN requests every month. Create an account, make a key, upload.",
        checks: ["No card to sign up", "Signed browser uploads, no key in the bundle", "A React uploader to drop in"],
      },
      {
        tone: "haze",
        shot: <StartupUsage />,
        title: "Pay for what you serve",
        body: "Past the free plan, the bill follows usage. Cached deliveries never count as transformations.",
        checks: ["Live usage in Settings", "No per-site pricing", "Video metered on encode time"],
      },
      {
        tone: "ocean",
        shot: <StartupUrls />,
        title: "Your Cloudinary URLs, mostly as they are",
        body: "The transformation syntax is close to Cloudinary's, so moving is mostly a change of host.",
        checks: ["w_, h_, c_, g_, q_auto, f_auto", "Overlays and effects", "A step-by-step migration guide"],
      },
      {
        tone: "dusk",
        shot: <StartupInHouse />,
        title: "Take it in-house later",
        body: "When running your own servers costs less than renting ours, run the same open-source engine yourself.",
        checks: ["AGPL-3.0, nothing held back", "Docker, Coolify, Dokploy or Railway", "Your bucket, your bill"],
      },
    ],
    steps: [
      { title: "Sign up free", body: "No card. Make an API key from the dashboard." },
      { title: "Copy your originals", body: "The migration script moves your files from Cloudinary into your bucket." },
      { title: "Change the host", body: "Point your image URLs at Openinary. Most transformations keep their syntax." },
    ],
    faqs: [
      {
        question: "How much will I pay?",
        answer: (
          <>
            Start from the Cloudinary plan you are on and move the sliders to your real usage in the{" "}
            <a href="/pricing#calculator">cost calculator</a>. It uses public list prices on both sides.
          </>
        ),
      },
      {
        question: "Am I locked in?",
        answer:
          "No. The engine is open source under the AGPL-3.0, Cloud and self-hosted run the same code, and on pay as you go your files can live in your own S3 bucket. Leaving is a container and a bucket, not a rewrite.",
      },
      {
        question: "Will my Cloudinary URLs work?",
        answer: (
          <>
            Most of the syntax translates one to one: sizes, crops, gravity, format, quality, overlays and effects. The{" "}
            <a href={`${DOCS_URL}/migrate-from-cloudinary`}>migration guide</a> lists what differs.
          </>
        ),
      },
      overFree,
    ],
    cta: "See what you would pay.",
  },
  {
    slug: "agencies",
    metaTitle: "Image hosting for agencies, one bucket per client",
    metaDescription:
      "Keep every client's images and video in that client's own S3 bucket, from one Openinary account or one container per client. Same URLs on every project, nothing to license per site.",
    audience: "For agencies",
    title: "Each client's media in their own bucket.",
    lede: "One account for all your clients, or one container each. Same URLs on every project, nothing to license per site.",
    next: {
      hero: <TalkToUs location="solution_agencies_hero" />,
      ask: (
        <TalkToUs location="solution_agencies_faq" className="eyebrow-link mt-4">
          Talk to us about your clients
          <ArrowRight aria-hidden className="size-3.5" />
        </TalkToUs>
      ),
      final: <TalkToUs location="solution_agencies_cta" />,
    },
    heroTone: "haze",
    hero: <AgenciesShot />,
    section: "One setup for every client.",
    cards: [
      {
        tone: "clear",
        shot: <AgencySyntax />,
        title: "One URL syntax on every project",
        body: "Learn the transformations once. Every client site asks for sizes, crops and formats the same way, whichever bucket it reads from.",
        checks: ["S3, R2, Backblaze, Wasabi and the rest", "100+ buckets on one Cloud account", "A prefix per site if they share one"],
      },
      {
        tone: "ocean",
        shot: <AgencyKeys />,
        title: "A key per site",
        body: "Each site gets its own key, pinned to its bucket. A leaked key is one revoke, not a rotation across every project.",
        checks: ["Hashed before they are stored", "Expiry set at creation", "Disable a key without deleting it"],
      },
      {
        tone: "haze",
        shot: <AgencyUploader />,
        title: "An uploader for editors",
        body: "Drop the React uploader into the client's admin and they manage their own images. No FTP, no tickets for you.",
        checks: ["Drag and drop, batches of any size", "Signed uploads straight from the browser", "Images, video, audio and 3D"],
      },
      {
        tone: "dusk",
        shot: <AgencyReport />,
        title: "Numbers for the monthly report",
        body: "Deliveries, cache hits and failures are charted, so you can show a client what their media did.",
        checks: ["Hourly counts for a year", "Failure rate at a glance", "Recent video jobs"],
      },
    ],
    steps: [
      { title: "Add a bucket per client", body: "Ours, or the one the client already pays for. Nothing is copied out of it." },
      { title: "Give each site its key", body: "Pinned to that client's bucket, with an expiry if you want one." },
      { title: "Hand the client the uploader", body: "In their own admin, so their editors stop emailing you photos." },
    ],
    faqs: [
      {
        question: "What happens when a client leaves?",
        answer:
          "Their files are already in their bucket, so there is nothing to export. Remove the bucket from your account, or, self-hosted, hand over the container and the bucket. It's AGPL software, not a vendor account.",
      },
      {
        question: "Do I pay per site or per client?",
        answer: `No. Cloud bills usage across the account: ${min} a month minimum on pay as you go, with 100+ buckets. Self-hosted, run as many instances as you need for nothing.`,
      },
      {
        question: "Cloud or self-hosted for client work?",
        answer: (
          <>
            Both serve the same URLs. Cloud is less to run. Self-hosted suits clients who want everything on their own
            servers, with guides for <a href={`${DOCS_URL}/guides/coolify-deployment`}>Coolify</a> and{" "}
            <a href={`${DOCS_URL}/guides/dokploy-deployment`}>Dokploy</a>.
          </>
        ),
      },
      {
        question: "Can my team work in the same account?",
        answer: `Yes. Invite people with a role, ${paidPlan.seats}+ on pay as you go.`,
      },
    ],
    cta: "Set up your first client.",
  },
  {
    slug: "ecommerce",
    metaTitle: "Product image CDN for e-commerce",
    metaDescription:
      "Upload each product photo once. Grid, zoom and retina sizes come from the URL in AVIF or WebP, cached at the edge. Free plan, no card.",
    audience: "For e-commerce",
    title: "Lighter product photos. Faster product pages.",
    lede: "Upload each photo once. Grid, zoom and retina sizes come from the URL, in the lightest format each browser accepts.",
    next: {
      hero: (
        <TalkToUs location="solution_ecommerce_hero" topic="migration">
          Plan my migration
        </TalkToUs>
      ),
      ask: (
        <TalkToUs location="solution_ecommerce_faq" topic="migration" className="eyebrow-link mt-4">
          Ask about your catalogue
          <ArrowRight aria-hidden className="size-3.5" />
        </TalkToUs>
      ),
      final: (
        <TalkToUs location="solution_ecommerce_cta" topic="migration">
          Plan my migration
        </TalkToUs>
      ),
    },
    heroTone: "dawn",
    hero: <EcommerceShot />,
    section: "One upload, every size the shop needs.",
    cards: [
      {
        tone: "clear",
        shot: <ShopFormats />,
        title: "The lightest format, per browser",
        body: "AVIF where it's supported, WebP where it isn't, the original everywhere else. The URL in your theme never changes.",
        checks: ["q_auto weighs size against quality", "dpr_2 for retina screens", "Exact content type on every response"],
      },
      {
        tone: "haze",
        shot: <ShopPad />,
        title: "Square grids, nothing cropped",
        body: "Pad a portrait shot into a square with a background taken from the photo itself, instead of cutting off the product.",
        checks: ["c_pad with b_auto or b_blurred", "Borders and corners", "A placeholder when a photo is missing"],
      },
      {
        tone: "ocean",
        shot: <ShopImport />,
        title: "Catalogue imports that finish",
        body: "Large selections go up in batches with retries, so an import doesn't die halfway on a timeout.",
        checks: ["Checked by content at upload", "Folders per collection", "Or serve the bucket your photos are already in"],
      },
      {
        tone: "dusk",
        shot: <ShopVideo />,
        title: "Product video too",
        body: "Loops and unboxing videos transcoded on request, with a poster frame for the grid and your watermark if you want it.",
        checks: ["MP4 and WebM", "Poster frames from any second", "Overlays on video"],
      },
    ],
    steps: [
      { title: "Bring the catalogue", body: "Upload it, or on pay as you go connect the bucket your photos are already in." },
      { title: "Change the image URLs", body: "Ask for the size in your theme's image tags: w_400 for the grid, w_1600 for zoom." },
      { title: "Shoppers get the light version", body: "Each size is made once, then served from the edge cache to every shopper after." },
    ],
    faqs: [
      {
        question: "Does it work with my store platform?",
        answer:
          "If your theme lets you set an image URL, yes. Openinary is plain URLs, so it works with a headless storefront, a custom theme or a static site alike.",
      },
      {
        question: "Will it crop my products?",
        answer:
          "Only if you ask it to. c_pad fits the whole photo in the frame and fills the rest from the photo's own colours, so nothing gets cut.",
      },
      {
        question: "What does a busy sale day cost?",
        answer:
          "Each size is transformed once. After that, every shopper gets the cached file, and cached deliveries never count as transformations. You pay CDN requests at their published price.",
      },
      overFree,
    ],
    cta: "Try it on your own catalogue.",
  },
];

export const solutionBySlug = (slug: string) => solutions.find((s) => s.slug === slug);
