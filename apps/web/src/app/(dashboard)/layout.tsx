import { ONBOARDED_COOKIE } from "@openinary/ui/server";
import { cookies } from "next/headers";

import { DashboardShell } from "@/components/dashboard-shell";
import { WebDashboardProvider } from "@/components/dashboard-providers";
import { OnboardingGate } from "@/components/onboarding-gate";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  // Written by OnboardingGate once an account here is known to be onboarded.
  const onboarded = cookieStore.get(ONBOARDED_COOKIE)?.value === "1";

  return (
    <WebDashboardProvider>
      <DashboardShell>{children}</DashboardShell>
      <OnboardingGate onboardedHint={onboarded} />
    </WebDashboardProvider>
  );
}
