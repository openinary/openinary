import type { Metadata } from "next";

import { Shell } from "@/components/home-2/shell";

/** The marketing version of the homepage test (lib/homepage-test.ts). Not in the sitemap, only its homepage is indexed. */
export const metadata: Metadata = {
  title: "Openinary | Cut your Cloudinary bill",
  robots: { index: false, follow: false },
};

export default function Home2Layout({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>;
}
