"use client";

import { useEffect } from "react";

import { authClient } from "@/lib/auth-client";

/**
 * The marketing site's "Log out" lands here: end the session, clear the
 * signed-in hints (this app's and the one openinary.dev reads), then go back
 * to the site. Outside the (app) group, so no sign-in gate runs first. Always
 * the same destination, never one from the URL, so it can't redirect elsewhere.
 */
export default function SignOutPage() {
  useEffect(() => {
    const prod = location.hostname === "app.openinary.dev";
    authClient.signOut().finally(() => {
      document.cookie = "signed_in=0; path=/; max-age=31536000; samesite=lax";
      if (prod) {
        document.cookie = "openinary_signed_in=0; domain=.openinary.dev; path=/; max-age=31536000; samesite=lax; secure";
      }
      location.replace(prod ? "https://openinary.dev" : "/");
    });
  }, []);

  return (
    <p className="text-muted-foreground grid min-h-svh place-items-center text-sm" role="status">
      Signing out…
    </p>
  );
}
