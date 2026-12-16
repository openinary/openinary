/** Any CSS hex color, with or without `#`, as `#RRGGBB`. The opacity is dropped. Null when it is not one. */
export function toHex(text: string) {
  const digits = text.trim().replace(/^#/, "").toUpperCase();
  if (!/^[0-9A-F]+$/.test(digits)) return null;
  if (digits.length === 3 || digits.length === 4) return `#${[...digits.slice(0, 3)].map((d) => d + d).join("")}`;
  return digits.length === 6 || digits.length === 8 ? `#${digits.slice(0, 6)}` : null;
}
