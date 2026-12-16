import type { Metadata } from "next";

import { AgentChat } from "@/components/home-2/agent-chat";
import { CropFigure, WeightFigure } from "@/components/home-2/channels";
import { Glow, Heading, Lead, Section, Steps, Title } from "@/components/home-2/kit";
import { UrlPlayground } from "@/components/home-2/url-playground";
import { FaqBlock, FinalCta } from "@/components/site/shell";
import { Body, Container, H3, StartButtons } from "@/components/site/ui";
import { DOCS_URL } from "@openinary/site";

export const metadata: Metadata = { title: "Images at half the weight | Openinary" };

const details = [
  { title: "The right format, on its own", body: "f_auto tries AVIF, WebP and JPEG, compares the files and serves the smallest one the browser can open." },
  { title: "Crops that keep the subject", body: "g_auto finds the part of the photo people look at and keeps it in frame, at any ratio." },
  { title: "Backgrounds that match", body: "b_auto reads the colour around a product shot and fills the extra space with it. b_blurred uses the photo itself." },
  { title: "Your logo on every photo", body: "Lay an image over another from the URL and replace the watermark once, for the whole catalogue." },
  { title: "Corrections without Photoshop", body: "Brightness, contrast, fill light, sharpen, trim: each is a parameter you can stack." },
  { title: "iPhone and Photoshop files", body: "HEIC, HEIF and PSD files go in as they are. What comes out opens everywhere." },
];

const steps = [
  { title: "Start with the heaviest page", body: "A few photos usually hold most of the weight. Scan the page and take them first." },
  { title: "Ask for the size you show", body: "A 400 px card doesn't need a 3,000 px photo. Set w_ to the slot, and dpr_2 for sharp screens." },
  { title: "Add f_auto", body: "One parameter picks the format. You never export a WebP by hand again." },
  { title: "Let the cache work", body: "Each size is made once, on its first visit. After that it comes straight from the edge." },
];

const faqs = [
  {
    question: "How much lighter will my images get?",
    answer:
      "It depends on the photo. On the one above, at 800 px wide and with our default quality, the JPEG weighs 78 KB and the WebP 39 KB. Resizing oversized photos usually saves far more than the format does.",
  },
  {
    question: "Does quality drop?",
    answer: "Every format starts from a quality chosen for it, and you can set your own with q_, from 1 to 100. Your original is never modified.",
  },
  {
    question: "Which effects are missing?",
    answer: (
      <>
        Background removal, generative fill and text overlays. If you rely on one of them, Cloudinary is still the better pick. The{" "}
        <a href={`${DOCS_URL}/cloudinary-comparison`}>full comparison</a> lists every gap.
      </>
    ),
  },
  {
    question: "What counts as a transformation?",
    answer: "Making a new version of a file. Serving it again from the cache isn't one, however many people see it.",
  },
];

export default function Images() {
  return (
    <>
      <Container className="grid items-center gap-12 pt-16 md:pt-24 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <p className="text-[13px] text-lede">Images</p>
          <Title as="h1" className="mt-4">
            Ship the same photos at half the weight
          </Title>
          <Lead className="mt-6 mb-8 max-w-[460px]">
            Openinary resizes, crops and converts each image from its URL, then keeps the result at the edge.
          </Lead>
          <StartButtons location="home2_images" secondary={{ href: `${DOCS_URL}/media-transformations/image-transformations`, label: "Read the docs" }} />
        </div>
        <Glow className="min-h-[440px]">
          <WeightFigure />
        </Glow>
      </Container>

      <Section>
        <Heading title="Change the URL," muted="change the image" lead="Pick a look and read the link that makes it. The same letters as Cloudinary, in the same place." />
        <div className="mt-12">
          <UrlPlayground />
        </div>
      </Section>

      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <Glow className="min-h-[420px]">
            <CropFigure />
          </Glow>
          <div>
            <Title muted="Not five.">Upload one file.</Title>
            <Lead className="mt-5 max-w-[420px]">
              The header wants it wide, the grid wants a square, the story wants it tall. Each one is a ratio in the URL, cut around the subject.
            </Lead>
          </div>
        </div>
      </Section>

      <Section>
        <Heading title="What else the URL can do" />
        <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {details.map((d) => (
            <li key={d.title} className="border-t border-hair pt-5">
              <H3>{d.title}</H3>
              <Body className="mt-2">{d.body}</Body>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <Heading title="How to lighten a page" muted="in four moves" />
        <Steps steps={steps} />
      </Section>

      <AgentChat location="home2_images_agent" title="Let your agent" muted="write the URL." offer={["og", "avatar", "thumb", "sort"]} />

      <FaqBlock title="Image questions." faqs={faqs} />
      <FinalCta location="home2_images_footer" />
    </>
  );
}
