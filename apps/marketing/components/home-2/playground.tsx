"use client";

import { useEffect, useState } from "react";

import { DemoWorkspace, LiveDashboard, useDemo } from "@/components/home-3/demo/live";
import { focusRing } from "@/components/site/ui";
import { useSlide } from "@/hooks/use-slide";
import { Heading, Section } from "./kit";

const tabs = [
  { href: "/", label: "Assets" },
  { href: "/get-started/images", label: "Images" },
  { href: "/get-started/videos", label: "Videos" },
  { href: "/settings/buckets", label: "Buckets" },
];

/** Where the film was: the real dashboard on sample files, and a tab per screen worth a look. */
export function Playground() {
  return (
    <Section id="playground">
      <DemoWorkspace>
        <Heading center title="Try the dashboard" muted="before you sign up" lead="Resize a photo, trim a video, and watch the URL change. No account needed." />
        <Tabs />
        <div id="playground-panel" role="tabpanel" aria-label="The dashboard">
          <LiveDashboard className="mt-5 h-[640px] lg:h-[680px]" />
        </div>
        <p className="mt-4 text-center text-[13px] leading-5 text-ink-10">This is the real dashboard. Click anything, nothing is saved.</p>
      </DemoWorkspace>
    </Section>
  );
}

/** Follows the dashboard: moving around inside it moves the tab, and no tab is on for a screen without one. */
function Tabs() {
  const demo = useDemo();
  const [path, setPath] = useState("/");
  const list = useSlide();
  useEffect(() => {
    const moved = (e: MessageEvent) => {
      if (e.data?.type === "openinary-demo:path" && e.source === demo?.frame.current?.contentWindow) setPath(e.data.path);
    };
    addEventListener("message", moved);
    return () => removeEventListener("message", moved);
  }, [demo]);
  const on = tabs.findIndex((t) => t.href === path);
  const open = (i: number) => {
    setPath(tabs[i]!.href);
    demo?.run([{ do: "open", href: tabs[i]!.href }]);
  };
  const keys = (e: React.KeyboardEvent, i: number) => {
    const to = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    list.current!.querySelectorAll("button")[to]!.focus();
    open(to);
  };
  return (
    <div className="mt-8 flex justify-center">
      <div ref={list} className="seg" role="tablist" aria-label="Screens of the dashboard">
        <span className="seg-ind" aria-hidden />
        {tabs.map((t, i) => (
          <button
            key={t.href}
            type="button"
            role="tab"
            aria-selected={i === on}
            aria-controls="playground-panel"
            tabIndex={i === Math.max(on, 0) ? 0 : -1}
            onClick={() => open(i)}
            onKeyDown={(e) => keys(e, i)}
            data-track-event="playground_path_clicked"
            data-track-prop-location="home2"
            data-track-prop-path={t.href}
            className={focusRing}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}
