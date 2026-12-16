/** Lines to point at, by number, from 1. */
export interface CodeLines {
  /** Read this one. */
  marked?: number[];
  /** A diff: this line is new. */
  added?: number[];
  /** A diff: this line goes away. */
  removed?: number[];
}

export type LineMark = keyof CodeLines;

/** The mark of a line: a diff says more than a highlight. */
export const markOf = (lines: CodeLines | undefined, n: number): LineMark | undefined =>
  (["added", "removed", "marked"] as const).find((mark) => lines?.[mark]?.includes(n));

/** Puts the marks on the HTML of a highlighter that wraps each line in `<span class="line">`, as Shiki does. */
export function markHtml(html: string, lines?: CodeLines): string {
  let n = 0;
  return (
    html
      // The block around it already takes the focus to scroll.
      .replace(/(<pre[^>]*?) tabindex="0"/, "$1")
      .replace(/<span class="line(?=[ "])/g, (tag) => {
        const mark = markOf(lines, ++n);
        return mark ? tag.replace("<span", `<span data-mark="${mark}"`) : tag;
      })
  );
}
