"use client";

import { useSyncExternalStore } from "react";

import { APP_URL, isSignedIn } from "@openinary/site";

/**
 * Signed in to Openinary Cloud? Read from the hint cookie the Cloud app writes
 * on .openinary.dev (apps/cloud/web/src/components/app-shell.tsx). Only a
 * hint: false on the server and until hydration, so the first paint is always
 * the signed-out page.
 */
const noSubscribe = () => () => {};
export function useSignedIn() {
  return useSyncExternalStore(
    noSubscribe,
    () => isSignedIn(document.cookie),
    () => false,
  );
}

/** Signs out of the dashboard, then comes back to openinary.dev (apps/cloud/web/src/app/sign-out). */
export const SIGN_OUT_URL = `${APP_URL}/sign-out`;

/** The primary CTA's words: the dashboard is one click away once signed in. */
export function StartLabel() {
  return useSignedIn() ? "Open dashboard" : "Start for free";
}
