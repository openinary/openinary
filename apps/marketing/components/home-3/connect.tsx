"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { AGENT_LOGOS } from "@/components/site/agent-logos";

// Same commands as the docs (cloud/agent-setup.mdx).
const URL = "https://cdn.openinary.dev/mcp";
const commands: Record<string, string> = {
  "Claude Code": `claude mcp add --transport http --scope user openinary ${URL}`,
  Codex: `codex mcp add openinary --url ${URL}`,
  Cursor: `{ "mcpServers": { "openinary": { "url": "${URL}" } } }`,
};

export function Connect() {
  const [name, setName] = useState("Claude Code");
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-[14px] bg-surface p-3 ring-1 ring-hair">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Your agent">
        {AGENT_LOGOS.map((a) => (
          <button key={a.name} type="button" aria-pressed={name === a.name} onClick={() => setName(a.name)} className="choice flex h-9 items-center gap-2 px-3 text-[13px]">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-3.5">
              <path d={a.path} />
            </svg>
            {a.name}
          </button>
        ))}
        <button
          type="button"
          className="btn btn-sm btn-secondary ml-auto"
          onClick={() =>
            navigator.clipboard.writeText(commands[name]!).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            })
          }
        >
          {copied ? <Check aria-hidden className="size-3.5 text-ok" /> : <Copy aria-hidden className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="mt-3 rounded-[10px] bg-page px-4 py-4 font-mono text-[13px] leading-6 break-all shadow-[inset_0_0_0_0.5px_var(--hair)]">{commands[name]}</p>
      <p className="px-1 pt-3 pb-1 text-[13px] leading-5 text-ink-10">{name === "Cursor" ? "Goes in ~/.cursor/mcp.json." : "Run it once in your terminal."} Then sign in and approve the agent in your browser.</p>
    </div>
  );
}
