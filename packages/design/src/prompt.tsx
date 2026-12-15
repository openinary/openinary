"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "./button";
import { CopyIcon, useCopy } from "./copy";
import { cx } from "./cx";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./menu";
import { promptLinks, type PromptTool } from "./prompt-links";

export interface PromptProps extends Omit<React.ComponentProps<"section">, "title" | "children"> {
  /** What the prompt gets done: "Add Openinary to a Next.js app". */
  title: string;
  /** The prompt itself, as plain text. Line breaks are kept. */
  text: string;
  /** Adds an "Open in" menu with these tools. A tool is left out when the prompt is too long for a link. */
  openIn?: PromptTool[];
  /** How many lines show before "Show all". */
  lines?: number;
  /** Width, margin and position only. */
  className?: string;
}

/** A prompt to paste in an AI tool: its title, a copy button, and the start of its text. */
export function Prompt({ title, text, openIn = [], lines = 4, className, ...props }: PromptProps) {
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // A guess until the text is measured, so the card does not grow on load.
  const [long, setLong] = useState(() => text.split("\n").reduce((n, line) => n + Math.ceil((line.length || 1) / 90), 0) > lines);
  const [copied, write] = useCopy();
  const [refused, setRefused] = useState(false);
  const links = promptLinks(text, openIn);

  useEffect(() => {
    const el = body.current;
    if (!el || open) return;
    const observer = new ResizeObserver(() => setLong(el.scrollHeight > el.clientHeight + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, text, lines]);

  const copy = async () => {
    const done = await write(text);
    setRefused(!done);
    // Show the whole text, so it can be selected.
    if (!done) setOpen(true);
  };

  return (
    <section aria-labelledby={`${id}-title`} {...props} className={cx("oi-prompt oi-root", className)}>
      <div className="oi-prompt-head">
        <div id={`${id}-title`} className="oi-prompt-title">
          {title}
        </div>
        <div className="oi-prompt-actions">
          {links.length > 0 && (
            <Menu>
              <MenuTrigger
                render={
                  <Button variant="ghost" size="small" iconEnd={<ChevronDown />}>
                    Open in
                  </Button>
                }
              />
              <MenuContent align="end" minWidth={160}>
                {links.map((l) => (
                  <MenuItem key={l.tool} render={<a href={l.href} target="_blank" rel="noreferrer" />}>
                    {l.name}
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
          )}
          <Button size="small" icon={<CopyIcon copied={copied} />} onClick={copy}>
            Copy
          </Button>
          <span className="oi-sr-only" role="status">
            {refused ? "Copy failed. Select the text instead." : ""}
          </span>
        </div>
      </div>
      <div ref={body} id={`${id}-text`} className="oi-prompt-text" data-clamped={open ? undefined : ""} style={{ "--oi-prompt-lines": lines } as React.CSSProperties}>
        {text}
      </div>
      {(long || open) && (
        <div className="oi-prompt-foot">
          <Button variant="ghost" size="small" aria-expanded={open} aria-controls={`${id}-text`} onClick={() => setOpen(!open)}>
            {open ? "Show less" : "Show all"}
          </Button>
        </div>
      )}
    </section>
  );
}
