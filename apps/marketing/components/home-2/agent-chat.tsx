import { AgentWindow } from "@/components/home-3/agent-window";
import { AgentPrompt } from "@/components/site/agent-prompt";
import type { RequestId } from "@/lib/agent-script";
import { Glow, Lead, Section, Title } from "./kit";

/** Openinary from inside Claude Code: pick a request, see the calls, get the file. */
export function AgentChat({
  title = "Ask Claude Code",
  muted = "to handle the images.",
  offer = ["thumb", "avatar", "sort", "og", "remove"],
  location,
}: {
  title?: string;
  muted?: string;
  offer?: RequestId[];
  location: string;
}) {
  return (
    <Section>
      <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.25fr] lg:gap-16">
        <div>
          <Title muted={muted}>{title}</Title>
          <Lead className="mt-5 mb-8 max-w-[440px]">
            Connect Openinary over MCP and your agent sorts, resizes and hands back the link. Works with Claude Code, Codex and Cursor.
          </Lead>
          <AgentPrompt surface={location} prompt="evaluate" />
        </div>
        <Glow className="p-4 sm:p-8">
          <AgentWindow preview offer={offer} opening={offer[0]} className="h-[480px] w-full max-w-[520px]" />
        </Glow>
      </div>
    </Section>
  );
}
