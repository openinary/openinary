const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Cuts `text` before its last `end` characters. The second part is empty when the text is too short to be worth it. */
export function splitEnd(text: string, end: number): [start: string, end: string] {
  // Characters as people count them: a flag or an accented letter is never cut in two.
  const chars = Array.from(graphemes.segment(text), (s) => s.segment);
  if (end <= 0 || chars.length <= end + 4) return [text, ""];
  return [chars.slice(0, -end).join(""), chars.slice(-end).join("")];
}
