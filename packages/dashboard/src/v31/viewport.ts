"use client";

import { useSyncExternalStore } from "react";

/** The prototype's three layouts: desktop, tablet (≤1024 px) and mobile (≤640 px). */
export type Viewport = "desktop" | "tablet" | "mobile";

const MOBILE = "(max-width: 640px)";
const TABLET = "(max-width: 1024px)";

function read(): Viewport {
  if (window.matchMedia(MOBILE).matches) return "mobile";
  if (window.matchMedia(TABLET).matches) return "tablet";
  return "desktop";
}

function subscribe(onChange: () => void) {
  const queries = [MOBILE, TABLET].map((q) => window.matchMedia(q));
  for (const q of queries) q.addEventListener("change", onChange);
  return () => {
    for (const q of queries) q.removeEventListener("change", onChange);
  };
}

/** Desktop on the server; the real layout once mounted. */
export function useViewport(): Viewport {
  return useSyncExternalStore(subscribe, read, () => "desktop");
}
