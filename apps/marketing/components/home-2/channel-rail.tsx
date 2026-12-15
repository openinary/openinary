"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** The list that follows the big blocks and marks the one on screen. */
export function ChannelRail({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const { id } of items) {
      const el = document.getElementById(id);
      if (el) seen.observe(el);
    }
    return () => seen.disconnect();
  }, [items]);

  return (
    <nav aria-label="What Openinary does" className="sticky top-28 hidden self-start lg:block">
      <ul className="flex flex-col gap-1">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? "true" : undefined}
              className={cn(
                "flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] transition-colors duration-150",
                active === i.id ? "bg-tile font-medium text-ink-12" : "text-ink-10 hover:text-ink-12",
              )}
            >
              <span className={cn("size-1.5 rounded-full", active === i.id ? "bg-brand-500" : "bg-ink-6")} />
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
