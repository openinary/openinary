"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

const INSTALL = "npx create-openinary@latest";

/** The install line in a sunken well, with a copy button. */
export function InstallWell({ command = INSTALL, className }: { command?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div
      className={cn(
        "inline-flex max-w-full items-center gap-2.5 rounded-[10px] border-[0.5px] border-line bg-well py-1.5 pr-1.5 pl-3.5 shadow-[inset_0_1px_3px_var(--raised-drop)]",
        className,
      )}
    >
      <code className="truncate font-mono text-[13px] leading-5">
        <span className="text-ink-9 select-none">$ </span>
        <span className="text-ink-11">{command}</span>
      </code>
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy command"}
        onClick={() => {
          navigator.clipboard.writeText(command).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
        className="grid size-7 shrink-0 place-items-center rounded-md text-ink-10 transition-[background-color,color,transform] duration-150 hover:bg-ink-4 hover:text-ink-12 active:scale-[0.92]"
      >
        {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  );
}

