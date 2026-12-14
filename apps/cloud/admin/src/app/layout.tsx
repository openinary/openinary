import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import type * as React from "react";
import { AdminShell } from "@/components/admin-shell";
import Providers from "@/components/providers";
import "../index.css";

// Same faces as the customer dashboard (apps/cloud/web/src/app/layout.tsx):
// theme.css reads --font-inter and --font-geist-mono.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// No gate component here: src/middleware.ts refuses anyone but the
// administrator before this ever renders, so everything below is written for a
// reader who is already known to be allowed in.

export const metadata: Metadata = {
  title: "Openinary Admin",
  description: "Account administration",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // The font classes sit on <body>, not <html>: next-themes writes the
    // `dark` class onto <html> from a pre-hydration script, and a className
    // React also owns there is asking for the two to fight.
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${geistMono.variable} antialiased`}>
        <Providers>
          <AdminShell>{children}</AdminShell>
        </Providers>
      </body>
    </html>
  );
}
