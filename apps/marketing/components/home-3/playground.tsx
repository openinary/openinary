"use client";

import { useEffect, useRef } from "react";

import { AgentWindow } from "@/components/home-3/agent-window";
import { DemoWorkspace, LiveDashboard, useDemo } from "@/components/home-3/demo/live";
import { focusRing } from "@/components/site/ui";
import { cn } from "@/lib/utils";

const paths: { href: string; title: string; body: string }[] = [
  { href: "/get-started/images", title: "Resize a photo", body: "Five presets, then your own size, format and quality. Watch the weight change." },
  { href: "/get-started/videos", title: "Trim a video", body: "Keep the seconds you want from a 12 second clip, and read the URL it makes." },
  { href: "/settings/buckets", title: "Look at the buckets", body: "One workspace over Amazon S3, Cloudflare R2, Wasabi and Backblaze." },
];

/** The whole dashboard at full size. It opens on three ways in, or none. */
export function Playground() {
  return (
    <DemoWorkspace className="mx-auto max-w-[1680px] px-3 sm:px-5">
      <Intro />
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
        <LiveDashboard className="h-[720px] xl:h-[min(860px,calc(100dvh-110px))]" />
        <AgentWindow className="h-[440px] xl:h-[min(860px,calc(100dvh-110px))]" offer={["thumb", "teaser", "avatar", "sort", "og", "remove", "log"]} />
      </div>
    </DemoWorkspace>
  );
}

function Intro() {
  const demo = useDemo();
  const open = (href: string) => demo?.run([{ do: "open", href }]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const close = () => dialog.current?.close();
  return (
    <dialog
      ref={dialog}
      aria-labelledby="playground-title"
      onClick={(e) => e.target === e.currentTarget && close()}
      className="m-auto w-[calc(100%-32px)] max-w-[560px] rounded-[16px] bg-panel p-0 text-ink-12 shadow-menu ring-1 ring-hair backdrop:bg-black/60"
    >
      <div className="p-6 sm:p-8">
        <h1 id="playground-title" className="text-[20px] leading-7 font-medium tracking-[-0.02em]">
          Explore the playground
        </h1>
        <p className="mt-2 text-[14px] leading-[22px] text-ink-muted">Our real dashboard, on sample files. No account needed, and the photos you add stay on your device.</p>
        <ul className="mt-6 flex flex-col gap-2">
          {paths.map((p) => (
            <li key={p.href}>
              <button
                type="button"
                onClick={() => {
                  open(p.href);
                  close();
                }}
                className={cn("w-full cursor-pointer rounded-[10px] bg-surface px-4 py-3.5 text-left ring-1 ring-hair transition-colors duration-150 hover:bg-tile", focusRing)}
              >
                <span className="block text-[14px] font-medium">{p.title}</span>
                <span className="mt-0.5 block text-[13px] leading-5 text-ink-10">{p.body}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              open("/?upload=true");
              close();
            }}
            className="btn btn-primary"
          >
            Start with your photo
          </button>
          <button type="button" onClick={close} className="btn btn-secondary">
            Look around
          </button>
        </div>
      </div>
    </dialog>
  );
}
