import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { focusRing } from "@/components/site/ui";
import { cn } from "@/lib/utils";
import { links3, rivals } from "./links";

export function CompareCards({ except }: { except?: string }) {
  const shown = rivals.filter((r) => r.slug !== except);
  return (
    <ul className={cn("grid gap-4 sm:grid-cols-2", shown.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
      {shown.map((r) => (
        <li key={r.slug}>
          <Link href={links3.compare(r.slug)} className={cn("group flex h-full min-h-[160px] flex-col rounded-[12px] bg-surface p-5 ring-1 ring-hair transition-colors duration-150 hover:bg-tile", focusRing)}>
            <span className="flex items-center justify-between text-[16px] leading-6 font-medium tracking-[-0.015em]">
              {r.name}
              <ArrowRight aria-hidden className="size-4 text-ink-10 transition-transform duration-150 group-hover:translate-x-0.5" />
            </span>
            <span className="mt-auto pt-8 text-[14px] leading-[22px] text-ink-10">{r.line}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
