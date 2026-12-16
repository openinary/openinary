/** Joins class names, skipping what is falsy. */
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
