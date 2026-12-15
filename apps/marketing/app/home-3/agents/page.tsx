import type { Metadata } from "next";

import { Connect } from "@/components/home-3/connect";
import { AgentWindow } from "@/components/home-3/agent-window";
import { DemoWorkspace, LiveDashboard } from "@/components/home-3/demo/live";
import { Block, Cta, Head } from "@/components/home-3/kit";
import { FaqBlock, FinalCta, SplitHeading } from "@/components/site/shell";
import { Body, Container, H3, TextLink } from "@/components/site/ui";
import { DOCS_URL } from "@openinary/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Openinary for agents" };

// The real server's tools, in cloud/server/shared/mcp-tools.ts.
const tools = [
  ["get_account", "Read the bucket, the delivery address and where API keys live", "Reads"],
  ["list_files", "List the files and folders at one level", "Reads"],
  ["get_file", "Get a file, and the URL of any size or format of it", "Reads"],
  ["create_upload_url", "Get a short-lived signature to send new files", "Writes"],
  ["create_folder", "Add a folder", "Writes"],
  ["move", "Move a file or a whole folder", "Writes"],
  ["rename", "Rename in place", "Writes"],
  ["delete", "Delete for good, after checking with you", "Deletes"],
];

const control = [
  ["You approve it once", "Connecting opens your browser. You sign in, pick the bucket the agent may use, and approve it by name."],
  ["Tools have switches", "Turn off delete, or everything that writes, for the whole workspace. A tool that is off is never offered."],
  ["Every call is logged", "Which agent, which tool, which file, and whether it worked. The log keeps 90 days."],
  ["Keys stay out of the chat", "The agent never asks for a password or an API key. A teammate who can only read has an agent that can only read."],
];

const faqs = [
  {
    question: "Which agents work with it?",
    answer: "Claude Code, Codex and Cursor have a command on this page. Any client that accepts a remote MCP server over HTTP can connect with the same address.",
  },
  {
    question: "Is the session on this page live?",
    answer: "No. It plays a few set requests on sample files in your browser, next to our real dashboard. The tool names and the URLs are the real ones.",
  },
  {
    question: "Does it work when I host Openinary myself?",
    answer: "The file tools are on Cloud only. On your own server, an agent can use the REST API with a key, and read the docs through their own MCP server.",
  },
  {
    question: "Is it finished?",
    answer: "It's in production and marked experimental in the dashboard, because tools may still be added or renamed.",
  },
  {
    question: "Can an agent start without an account?",
    answer:
      "Yes. It can open a temporary workspace with one API call, limited to 100 MB of images and no video. You claim it by email to keep it, and it's deleted on a set date if you don't.",
  },
];

export default function Agents() {
  return (
    <>
      <Container className="pt-20 md:pt-28">
        <Head as="h1" title={<>Give your agent <br className="max-sm:hidden" />a media library.</>}>
          <p>Connect Openinary to Claude Code, Codex or Cursor. Ask for a file, a crop or a clean folder, and stay in your editor.</p>
        </Head>
        <div className="mt-10 max-w-[760px]">
          <Connect />
        </div>
      </Container>

      <div className="mx-auto max-w-[1400px] px-5 pt-16">
        <DemoWorkspace className="grid gap-3 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
          <AgentWindow className="h-[440px] lg:h-[560px] xl:h-[600px]" opening="sort" offer={["sort", "avatar", "teaser", "remove", "log", "og"]} />
          <LiveDashboard className="h-[640px] lg:h-[560px] xl:h-[600px]" />
        </DemoWorkspace>
      </div>

      <Block>
        <SplitHeading title="Eight tools, named after what they do." aside="Small enough for an agent to pick the right one on the first try.">
          <TextLink href={`${DOCS_URL}/cloud/agent-setup`}>Read the setup guide</TextLink>
        </SplitHeading>
        <dl className="mt-12 overflow-hidden rounded-[14px] bg-surface ring-1 ring-hair">
          {tools.map(([name, what, kind], i) => (
            <div key={name} className={cn("grid gap-x-6 gap-y-1 px-5 py-4 text-[14px] leading-[22px] sm:grid-cols-[200px_1fr_auto]", i > 0 && "border-t-[0.5px] border-hair")}>
              <dt className="font-mono text-[13px]">{name}</dt>
              <dd className="text-ink-11">{what}</dd>
              <dd className={cn("text-[13px]", kind === "Deletes" ? "text-bad" : kind === "Writes" ? "text-warn" : "text-ink-10")}>{kind}</dd>
            </div>
          ))}
        </dl>
      </Block>

      <Block>
        <SplitHeading title="You decide what it may touch." />
        <dl className="mt-12 grid gap-x-16 gap-y-12 md:grid-cols-2">
          {control.map(([title, body]) => (
            <div key={title} className="border-l border-hair pl-6">
              <dt><H3>{title}</H3></dt>
              <dd><Body className="mt-2">{body}</Body></dd>
            </div>
          ))}
        </dl>
        <Cta location="home3_agents" className="mt-12" />
      </Block>

      <FaqBlock title="Before you connect it." faqs={faqs} />
      <FinalCta location="home3_agents_footer" title="One command, then just ask." install={false} />
    </>
  );
}
