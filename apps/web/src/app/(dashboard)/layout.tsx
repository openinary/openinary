import { SidebarProvider } from "@openinary/ui";
import { ONBOARDED_COOKIE, SIDEBAR_COOKIE } from "@openinary/ui/server";
import { cookies } from "next/headers";

import { ChatbotButton } from "@/components/chatbot-button";
import { DashboardShell } from "@/components/dashboard-shell";
import { WebDashboardProvider } from "@/components/dashboard-providers";
import { OnboardingGate } from "@/components/onboarding-gate";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const sidebarOpen = cookieStore.get(SIDEBAR_COOKIE)?.value !== "false";
  // Written by OnboardingGate once an account here is known to be onboarded.
  const onboarded = cookieStore.get(ONBOARDED_COOKIE)?.value === "1";

  return (
    <WebDashboardProvider>
      <SidebarProvider defaultOpen={sidebarOpen}>
        <DashboardShell>{children}</DashboardShell>
        <ChatbotButton />
        <OnboardingGate onboardedHint={onboarded} />
      </SidebarProvider>
    </WebDashboardProvider>
  );
}
