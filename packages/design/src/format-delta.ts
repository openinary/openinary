/** 0.124 is "+12%", -0.0312 "-3.1%". Nothing for a change from zero, which has no percentage. */
export function formatDelta(delta: number | undefined) {
  if (delta === undefined || !Number.isFinite(delta)) return undefined;
  const text = new Intl.NumberFormat("en-US", {
    style: "percent",
    signDisplay: "exceptZero",
    // One decimal under 10%, where it matters.
    maximumFractionDigits: Math.abs(delta) < 0.1 ? 1 : 0,
  }).format(delta);
  // The sign of what is shown: 0.0001 reads "0%", so it did not go up.
  return { text, direction: text.startsWith("+") ? "up" : text.startsWith("-") ? "down" : "flat" } as const;
}
