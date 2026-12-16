"use client";

import { useEffect, useState } from "react";

import type { Sponsor } from "@/lib/sponsors";
import { cn } from "@/lib/utils";

export function SponsorLink({ sponsor, location, children }: { sponsor: Sponsor; location: string; children?: React.ReactNode }) {
  return (
    <a
      href={sponsor.url}
      target="_blank"
      rel="sponsored noopener"
      title={sponsor.tagline}
      data-track-event="sponsor_visited"
      data-track-prop-location={location}
      data-track-prop-sponsor={sponsor.name}
      className="inline-flex items-center gap-2.5 text-[14px] leading-5 text-ink-11 transition-colors hover:text-ink-12"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- already small, and it changes with the sponsor */}
      <img src={`/api/sponsors/logo/${sponsor.id}`} alt="" width={24} height={24} className="size-6 rounded-md object-contain" />
      {sponsor.name}
      {children}
    </a>
  );
}

/** The footer's sponsors. Fetched from the browser so every page can stay static; nothing shows until there is one. */
export function SponsorLogos({ className }: { className?: string }) {
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  useEffect(() => {
    fetch("/api/sponsors")
      .then((r) => (r.ok ? r.json() : { sponsors: [] }))
      .then((data) => setSponsors(data.sponsors))
      .catch(() => {});
  }, []);

  if (!sponsors.length) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-8 gap-y-4", className)}>
      <span className="text-[12px] text-ink-9">Sponsored by</span>
      {sponsors.map((s) => (
        <SponsorLink key={s.id} sponsor={s} location="footer" />
      ))}
    </div>
  );
}
