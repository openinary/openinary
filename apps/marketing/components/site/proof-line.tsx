"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Proof = { stars: number | null; contributors: number | null; servers: number | null };

const n = new Intl.NumberFormat("en-US");

/**
 * The line under the hero buttons: no card needed, and the live GitHub star
 * count from the same cache as /sponsors.
 */
export function ProofLine() {
  const [proof, setProof] = useState<Proof | null>(null);

  useEffect(() => {
    fetch("/api/proof")
      .then((r) => (r.ok ? r.json() : null))
      .then(setProof, () => setProof(null));
  }, []);

  // One line under the hero buttons: the reassurance, then the live star
  // count once it arrives (left out if GitHub didn't answer).
  return (
    <p className="mt-3 text-[13px] leading-5 text-soft">
      Free plan, no card required
      {proof?.stars ? (
        <span className="max-sm:hidden">
          <span aria-hidden className="mx-1.5 opacity-60">·</span>
          <Link href="/sponsors#figures" className="transition-colors hover:text-ink-12">
            {n.format(proof.stars)} stars on GitHub
          </Link>
        </span>
      ) : null}
    </p>
  );
}
