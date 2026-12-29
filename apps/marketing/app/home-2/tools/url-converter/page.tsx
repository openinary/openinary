import type { Metadata } from "next";

import { ConverterPage } from "@/components/home-2/converter-page";

export const metadata: Metadata = { title: "Cloudinary URL converter | Openinary" };

export default function Converter() {
  return <ConverterPage location="home2_converter_footer" />;
}
