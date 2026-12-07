"use client";

import { Palette, Shell } from "@openinary/dashboard";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";

import { AppSidebar, AppTopBar, UPLOADER_HREF, useSettingsGroups } from "@/components/sidebar/app-sidebar";
import { useSession } from "@/lib/auth-client";

/**
 * The sidebar and the frame every dashboard route draws in, mounted once for
 * all of them, so moving between pages never swaps the shell.
 */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // The queue monitor is a bare debugging page, outside the shell.
  if (pathname.startsWith("/debug")) return children;
  return (
    <Suspense>
      <Frame>{children}</Frame>
    </Suspense>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const groups = useSettingsGroups();

  // The middleware turns away requests without a session cookie; this
  // catches one that is there but no longer valid.
  useEffect(() => {
    if (!isPending && !session?.user) router.push("/login");
  }, [session, isPending, router]);

  return (
    <>
      <Shell sidebar={<AppSidebar />} top={<AppTopBar />}>
        {children}
      </Shell>
      <Palette uploaderHref={UPLOADER_HREF} settings={groups.flatMap((g) => g.items)} />
    </>
  );
}
