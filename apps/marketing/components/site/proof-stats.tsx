"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

const n = new Intl.NumberFormat("en-US");

// What the static page ships with, from /sponsors on December 27, 2026. The
// live figure replaces each one; it stays only if its source didn't answer.
const stats = [
  ["installs", "servers installed", 1142],
  ["stars", "stars on GitHub", 482],
  ["contributors", "contributors", 22],
  ["releases", "releases", 47],
] as const;

type Proof = Partial<Record<(typeof stats)[number][0], number | null>>;

/** The four figures on the homepage, live from the same hourly cache as /sponsors. */
export function ProofStats({ className, itemClassName }: { className?: string; itemClassName?: string }) {
  const [proof, setProof] = useState<Proof | null>(null);

  useEffect(() => {
    fetch("/api/proof")
      .then((r) => (r.ok ? r.json() : null))
      .then(setProof, () => setProof(null));
  }, []);

  return (
    <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4", className)}>
      {stats.map(([key, label, fallback]) => (
        <div key={key} className={cn("flex flex-col-reverse gap-2", itemClassName)}>
          <dt className="text-[14px] text-ink-10">{label}</dt>
          <dd className="text-[28px] leading-none font-medium tracking-[-0.035em] tabular-nums">{n.format(proof?.[key] || fallback)}</dd>
        </div>
      ))}
    </dl>
  );
}
