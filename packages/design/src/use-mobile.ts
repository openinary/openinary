"use client";

import { useSyncExternalStore } from "react";

/** Below this, dialogs and menus are bottom sheets. The CSS files repeat it: a media query cannot read a variable. */
const QUERY = "(max-width: 640px)";

const subscribe = (onChange: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};

/** False on the server and on the first render, then the real width. */
export const useMobile = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
