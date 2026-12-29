import type { Metadata } from "next";

import { ConverterPage } from "@/components/home-2/converter-page";
import { SiteShell } from "@/components/site/shell";

export const metadata: Metadata = {
  title: "Cloudinary URL converter | Openinary",
  description:
    "Paste a Cloudinary URL and get the Openinary one, with what stays, what changes and what has no equivalent. No account needed.",
  alternates: { canonical: "/cloudinary-url-converter" },
};

export default function Converter() {
  return (
    <SiteShell>
      <ConverterPage location="converter_footer" />
    </SiteShell>
  );
}
