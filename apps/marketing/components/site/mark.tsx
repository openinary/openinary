import { useId } from "react";

import { MARK } from "@openinary/site";

import { cn } from "@/lib/utils";

const { body: BODY, rays: RAYS, wedges: WEDGES } = MARK;

const step = (o: number) => ({ "--o": o }) as React.CSSProperties;

/**
 * The Openinary mark alone, in currentColor. Inside a hovered link a wave
 * dims each piece in turn: the rays under the burst left to right, then the
 * top back over from right to left (`.mark-piece` in styles/index.css).
 */
export function Mark({ className }: { className?: string }) {
  const id = useId().replace(/[^\w-]/g, ""); // safe inside url(#...)
  return (
    <svg viewBox="0 0 104 104" fill="currentColor" aria-hidden className={cn("mark", className)}>
      <defs>
        {WEDGES.map((points, i) => (
          <clipPath key={points} id={`${id}w${i}`}>
            <polygon points={points} />
          </clipPath>
        ))}
      </defs>
      {RAYS.map((d, i) => (
        <path key={d} d={d} className="mark-piece" style={step(i)} />
      ))}
      {WEDGES.map((points, i) => (
        <path
          key={points}
          d={BODY}
          clipPath={`url(#${id}w${i})`}
          className="mark-piece"
          style={step(RAYS.length + i)}
        />
      ))}
    </svg>
  );
}
