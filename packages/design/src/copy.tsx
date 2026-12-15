"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "./button";

/** Clipboard API first. A self-hosted instance on plain http has none: there, the old command. */
async function write(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const fill = (event: ClipboardEvent) => {
      event.clipboardData?.setData("text/plain", text);
      event.preventDefault();
    };
    document.addEventListener("copy", fill, { once: true });
    const done = document.execCommand("copy");
    document.removeEventListener("copy", fill);
    return done;
  }
}

/** Copies, then says so for a moment. When the browser refuses, `copied` stays false and `copy` answers false. */
export function useCopy() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (text: string) => {
    if (!(await write(text))) return false;
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
    return true;
  };
  return [copied, copy] as const;
}

/** @internal The copy icon and the check, stacked: they swap without moving anything. Says "Copied" once. */
export function CopyIcon({ copied }: { copied: boolean }) {
  return (
    <>
      <span className="oi-copy-icon" data-copied={copied ? "" : undefined} aria-hidden>
        <Copy />
        <Check />
      </span>
      <span className="oi-sr-only" role="status">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}

/** @internal The copy button of a Code block, a Docs table and a Detail list. */
export function CopyButton({ text, label, className }: { text: string; label: string; className?: string }) {
  const [copied, copy] = useCopy();
  return <Button className={className} variant="ghost" size="small" icon={<CopyIcon copied={copied} />} aria-label={label} onClick={() => copy(text)} />;
}
