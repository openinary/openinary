import { ONBOARDED_COOKIE, SIDEBAR_COOKIE } from "@openinary/ui/server";
import { cookies } from "next/headers";

import { AppShell } from "@/components/app-shell";
import { SIGNED_IN_HINT_COOKIE } from "@/lib/cookies";

// The route group adds no URL segment: (app)/page.tsx is still "/". It exists
// so every signed-in route shares one shell (session gate, providers, sidebar)
// instead of each page rebuilding it.
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const sidebarOpen = cookieStore.get(SIDEBAR_COOKIE)?.value !== "false";

  // Hint written by AppShell once the session is known, so the first paint
  // can guess which screen is coming (shell skeleton or sign-in form).
  const signedIn = cookieStore.get(SIGNED_IN_HINT_COOKIE)?.value === "1";
  // Written by OnboardingGate once an account here is known to be onboarded.
  const onboarded = cookieStore.get(ONBOARDED_COOKIE)?.value === "1";
  // Better Auth's own last-used cookie, so the sign-in form greets a
  // returning visitor right from the server render, with no swap.
  const lastMethod =
    cookieStore.get("better-auth.last_used_login_method")?.value ?? null;

  return (
    <AppShell
      sidebarDefaultOpen={sidebarOpen}
      signedInHint={signedIn}
      onboardedHint={onboarded}
      lastMethodHint={lastMethod}
    >
      {children}
    </AppShell>
  );
}
