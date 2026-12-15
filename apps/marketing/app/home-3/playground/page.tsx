import type { Metadata } from "next";

import { Playground } from "@/components/home-3/playground";
import { FinalCta } from "@/components/site/shell";
import { Body, Container, H3 } from "@/components/site/ui";

export const metadata: Metadata = { title: "Playground | Openinary" };

const facts = [
  ["What you're using", "The dashboard our customers open, with sample files where its server would be. Images are resized by your browser, so nothing is uploaded."],
  ["What changes on Cloud", "The engine compares AVIF, WebP and JPEG and keeps the lightest, centres a crop on the subject, and serves the result from the edge."],
  ["What Claude does here", "It plays set requests with the tools our MCP server has. Connected to your account, it takes yours."],
];

export default function PlaygroundPage() {
  return (
    <div className="pt-4">
      <Playground />
      <Container className="pt-20">
        <dl className="grid gap-10 md:grid-cols-3">
          {facts.map(([title, body]) => (
            <div key={title} className="border-l border-hair pl-5">
              <dt><H3>{title}</H3></dt>
              <dd><Body className="mt-2">{body}</Body></dd>
            </div>
          ))}
        </dl>
      </Container>
      <FinalCta location="home3_playground_footer" title="Now with your own files." />
    </div>
  );
}
