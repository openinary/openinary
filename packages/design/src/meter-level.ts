/** How full, and whether it is time to say so: amber from 90%, red past the limit. */
export function meterLevel(value: number, max: number) {
  // A limit of zero is full as soon as something is used.
  const ratio = max > 0 ? Math.max(0, value) / max : value > 0 ? Infinity : 0;
  return { percent: Math.min(100, ratio * 100), level: ratio > 1 ? "over" : ratio >= 0.9 ? "near" : "ok" } as const;
}
