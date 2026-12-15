"use client";

import posthog from "posthog-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { DashboardShot } from "@/components/site/dashboard-shot";
import type { DemoStep } from "@/lib/agent-script";
import { cn } from "@/lib/utils";

type Demo = {
  frame: React.RefObject<HTMLIFrameElement | null>;
  /** What the agent asks of the dashboard. Waits for it to be up, does nothing without one. */
  run: (steps: DemoStep[]) => void;
  reset: () => void;
  /** The visitor clicked somewhere in the demo: the agent stops acting by itself. */
  taken: React.RefObject<boolean>;
};
const Context = createContext<Demo | null>(null);
export const useDemo = () => useContext(Context);

type DemoWindow = Window & { openinaryDemo?: { run: (steps: DemoStep[]) => Promise<void> } };

/** One dashboard and the things around it that act on it. */
export function DemoWorkspace({ className, children }: { className?: string; children: React.ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const taken = useRef(false);
  const waiting = useRef<DemoStep[]>([]);
  const run = useCallback((steps: DemoStep[]) => {
    const demo = (frame.current?.contentWindow as DemoWindow | null)?.openinaryDemo;
    if (demo) void demo.run(steps);
    else waiting.current.push(...steps);
  }, []);
  useEffect(() => {
    const ready = (e: MessageEvent) => {
      if (e.data !== "openinary-demo:ready" || e.source !== frame.current?.contentWindow) return;
      const steps = waiting.current.splice(0);
      if (steps.length) run(steps);
    };
    addEventListener("message", ready);
    return () => removeEventListener("message", ready);
  }, [run]);
  const demo = useMemo(() => ({ frame, taken, run, reset: () => frame.current?.contentWindow?.location.reload() }), [run]);
  return (
    <Context value={demo}>
      <div className={className} onPointerDownCapture={() => (taken.current = true)} onKeyDownCapture={() => (taken.current = true)}>
        {children}
      </div>
    </Context>
  );
}

/** The narrowest the app is laid out: a small laptop on a desktop, a phone under that. Shown smaller, never squeezed. */
const DESKTOP = 1180;
const PHONE = 375;

/**
 * The real dashboard: cloud-web itself, built with a sample workspace in
 * place of its server (apps/cloud/web/src/demo). On a phone or a tablet it is
 * the app's own mobile and tablet layout.
 */
export function LiveDashboard({ start = "/", className }: { start?: string; className?: string }) {
  const demo = useDemo();
  const own = useRef<HTMLIFrameElement>(null);
  const frame = demo?.frame ?? own;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; k: number }>();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = box.current!;
    const shown = frame.current;
    let screen = start;
    // Presses inside the frame don't reach the site's own count. The screen is all that is said:
    // a button there can carry the name of a photo the visitor added.
    const pressed = (e: Event) => e.isTrusted && posthog.capture("demo_clicked", { screen });
    const up = () => {
      setReady(true);
      // A reset loads a new document; adding the same listener twice does nothing.
      frame.current?.contentDocument?.addEventListener("click", pressed, true);
    };
    const fit = new ResizeObserver(() => {
      const w = Math.max(matchMedia("(min-width: 1024px)").matches ? DESKTOP : PHONE, el.clientWidth);
      const k = el.clientWidth / w;
      setSize({ w, h: el.clientHeight / k, k });
      // The frame may have loaded before this page woke up.
      if ((frame.current?.contentWindow as DemoWindow | null)?.openinaryDemo) up();
    });
    fit.observe(el);
    const told = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      if (e.data === "openinary-demo:ready") up();
      if (e.data?.type === "openinary-demo:path") screen = e.data.path;
      // The demo's sign-up popup (cloud-web's src/demo/signup.tsx).
      if (e.data?.type === "openinary-demo:signup-shown") {
        posthog.capture("demo_signup_shown", { action: e.data.call });
        // On a phone it comes up from the bottom of the demo, which may be below the screen.
        el.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
      if (e.data?.type === "openinary-demo:signup-clicked") posthog.capture("cloud_cta_clicked", { location: "demo_popup", action: e.data.call });
    };
    addEventListener("message", told);
    // A click in the frame never reaches this page, the focus it takes does.
    const took = () => {
      if (demo && document.activeElement === frame.current) demo.taken.current = true;
    };
    addEventListener("blur", took);
    return () => {
      fit.disconnect();
      shown?.contentDocument?.removeEventListener("click", pressed, true);
      removeEventListener("message", told);
      removeEventListener("blur", took);
    };
  }, [demo, frame, start]);

  return (
    <div ref={box} className={cn("relative overflow-hidden rounded-[14px] bg-page shadow-[0_24px_60px_-28px_rgb(0_0_0/0.45)]", className)}>
      {/* The same page as a picture, until the app is up. */}
      {start === "/" ? <DashboardShot page="assets" className={cn("absolute inset-x-0 top-0 transition-opacity duration-300 max-lg:hidden", ready && "opacity-0")} /> : null}
      <iframe
        ref={frame}
        src={`/demo/demo.html#${start}`}
        title="The Openinary dashboard, with a sample workspace"
        loading="lazy"
        data-lenis-prevent
        style={size ? { width: size.w, height: size.h, transform: `scale(${size.k})` } : undefined}
        className={cn("absolute top-0 left-0 size-full origin-top-left border-0 transition-opacity duration-300", !ready && "opacity-0")}
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[14px] ring-[0.5px] ring-hair ring-inset" />
    </div>
  );
}
