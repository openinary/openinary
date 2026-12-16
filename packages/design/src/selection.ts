/**
 * The selection after one row was checked or unchecked. With `anchor`, the last
 * row touched, every row in between follows, as in a file manager.
 */
export function selectRange(ids: readonly string[], selected: ReadonlySet<string>, id: string, checked: boolean, anchor?: string) {
  const to = ids.indexOf(id);
  const from = anchor === undefined ? -1 : ids.indexOf(anchor);
  const rows = from < 0 || to < 0 ? [id] : ids.slice(Math.min(from, to), Math.max(from, to) + 1);
  const next = new Set(selected);
  for (const row of rows) checked ? next.add(row) : next.delete(row);
  return next;
}
