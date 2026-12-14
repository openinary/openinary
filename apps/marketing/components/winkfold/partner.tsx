import { Quicksand } from "next/font/google";

import { Mark } from "@/components/site/mark";
import { cn } from "@/lib/utils";

// Winkfold's wordmark face, loaded only on the pages that show it.
const quicksand = Quicksand({ subsets: ["latin"], weight: "700", display: "swap" });

/** Winkfold's mark (public/partners/winkfold.svg, from their site) and wordmark. */
export function WinkfoldLogo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-[0.3em] text-ink-12", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/partners/winkfold.svg" alt="" className="size-[1.3em] shrink-0" />
      <span className={cn(quicksand.className, "tracking-[-0.045em]")}>winkfold</span>
    </span>
  );
}

export function OpeninaryLogo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-[0.45em] font-display font-semibold tracking-[-0.03em] text-ink-12",
        className,
      )}
    >
      <Mark className="size-[1.05em] shrink-0" />
      Openinary
    </span>
  );
}

/** Openinary × Winkfold, side by side; the font size scales both. */
export function Lockup({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 sm:gap-4", className)} role="img" aria-label="Openinary and Winkfold">
      <OpeninaryLogo />
      <span aria-hidden className="text-[0.8em] font-light text-ink-9">
        ×
      </span>
      <WinkfoldLogo />
    </div>
  );
}
