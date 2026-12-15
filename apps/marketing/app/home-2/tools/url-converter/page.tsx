import type { Metadata } from "next";

import { Arrow, Heading, Lead, Section, Steps, Title } from "@/components/home-2/kit";
import { UrlConverter } from "@/components/home-2/url-converter";
import { FaqBlock, FinalCta } from "@/components/site/shell";
import { Container } from "@/components/site/ui";
import { DOCS_URL } from "@openinary/site";

export const metadata: Metadata = { title: "Cloudinary URL converter | Openinary" };

const steps = [
  { title: "Copy your files", body: "The migration script takes every original across and keeps the same paths." },
  { title: "Send new uploads here", body: "Swap the upload call, or drop in the React uploader." },
  { title: "Change your URLs", body: "Replace the domain and fix the few parameters the converter points out." },
  { title: "Keep both for a month", body: "Leave Cloudinary running so old links in emails and caches still open." },
];

const faqs = [
  {
    question: "Why does it say YOUR_BUCKET?",
    answer: "Your bucket's ID goes there. You'll find it in your Openinary dashboard once your account exists.",
  },
  {
    question: "What happens to parameters you don't support?",
    answer: "The converter removes them and tells you. Left in the URL, they would return a 404.",
  },
  {
    question: "Can I convert thousands of URLs?",
    answer: (
      <>
        Yes, with the script in the <a href={`${DOCS_URL}/migrate-from-cloudinary#convert-stored-urls`}>migration guide</a>. It runs on the URLs stored in your database.
      </>
    ),
  },
];

export default function Converter() {
  return (
    <>
      <Container className="pt-16 md:pt-24">
        <Title as="h1" className="max-w-[860px]">
          Will your Cloudinary URLs work on Openinary?
        </Title>
        <Lead className="mt-6 mb-10 max-w-[480px]">Paste one to find out. You get the new URL and the list of what changed.</Lead>
        <UrlConverter />
      </Container>
      <Section>
        <Heading title="Then move the rest" />
        <Steps steps={steps} />
        <p className="mt-10">
          <Arrow href={`${DOCS_URL}/migrate-from-cloudinary`}>Read the migration guide</Arrow>
        </p>
      </Section>
      <FaqBlock title="About the converter." faqs={faqs} />
      <FinalCta location="home2_converter_footer" />
    </>
  );
}
