import type { Metadata } from "next";

import { Shell } from "@/components/home-2/shell";
import { menu3 } from "@/components/home-3/links";

/** The developer version of the homepage test: the product itself leads, next to its agent. Not in the sitemap, only its homepage is indexed. */
export const metadata: Metadata = {
  title: "Openinary | The open-source media platform",
  robots: { index: false, follow: false },
};

export default function Home3Layout({ children }: { children: React.ReactNode }) {
  return (
    <Shell menu={menu3} location="home3_header">
      {children}
    </Shell>
  );
}
