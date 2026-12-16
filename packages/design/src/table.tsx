"use client";

import { useRender } from "@base-ui/react/use-render";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Checkbox } from "./checkbox";
import { cx } from "./cx";
import { selectRange } from "./selection";
import { SkeletonBox } from "./skeleton";

export interface TableProps extends Omit<React.ComponentProps<"div">, "title"> {
  /** What the rows are: "Files in Marketing assets". It names the table for screen readers. */
  label: string;
  /** What the columns need, in pixels. In a narrower place the table scrolls sideways. */
  minWidth?: number;
  /** Scrolls the rows under a header that stays, past this height in pixels or any CSS length. */
  maxHeight?: number | string;
  /** Rows are being fetched. The ones on screen stay, dimmed. For the first load, give the body a `TableSkeleton`. */
  loading?: boolean;
  /** In place of the rows: an `EmptyState` when there are none, or what went wrong and a button to try again. */
  message?: React.ReactNode;
  /** Under the rows: a `Pagination`, a total. */
  footer?: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** Rows of data on a tray. Holds one `TableHead` and one `TableBody`. */
export function Table({ label, minWidth = 280, maxHeight, loading, message, footer, className, children, ...props }: TableProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);

  // The keyboard needs a stop on it to scroll, and only then.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setScrolls(el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <div {...props} className={cx("oi-table oi-root", className)}>
      <div
        ref={scroller}
        className="oi-table-scroll oi-focus"
        style={{ maxHeight }}
        {...(scrolls && { tabIndex: 0, role: "region", "aria-label": label })}
      >
        <table aria-label={label} aria-busy={loading || undefined} style={{ minWidth }}>
          {children}
        </table>
      </div>
      {/* Always there, so a message that arrives is announced. */}
      <div role="status" className="oi-table-message">
        {message || (loading && <span className="oi-sr-only">Loading {label}</span>)}
      </div>
      {footer && <div className="oi-table-foot">{footer}</div>}
    </div>
  );
}

/** The names of the columns: `TableColumn`s, in one row. */
export function TableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead>
      <tr>{children}</tr>
    </thead>
  );
}

interface CellProps {
  /** `end` for numbers, dates that are compared, and the actions. Give the column and its cells the same. */
  align?: "start" | "end";
  /** Dropped when the table is under 560px wide. Give the column and its cells the same. */
  secondary?: boolean;
}

export interface TableColumnProps extends CellProps {
  /** The name of the column. */
  children: React.ReactNode;
  /** In pixels, or a CSS length. Columns without one share what is left. */
  width?: number | string;
  /** Keeps the name for screen readers only: the column of the actions. */
  hideLabel?: boolean;
  /** The order the rows are in, when this column gives it. */
  sort?: "ascending" | "descending";
  /** Makes the name a button. Called with the order to apply: the other one, or `ascending` first. */
  onSort?: (sort: "ascending" | "descending") => void;
}

/** One column: its name, its width, and its sort. */
export function TableColumn({ align, secondary, width, hideLabel, sort, onSort, children }: TableColumnProps) {
  const Arrow = sort === "ascending" ? ArrowUp : sort === "descending" ? ArrowDown : ChevronsUpDown;
  return (
    <th scope="col" aria-sort={sort} data-align={align} data-secondary={secondary ? "" : undefined} style={{ width }}>
      {onSort ? (
        <button type="button" className="oi-table-sort oi-focus" onClick={() => onSort(sort === "ascending" ? "descending" : "ascending")}>
          <span className="oi-truncate">{children}</span>
          <Arrow />
        </button>
      ) : (
        <span className={hideLabel ? "oi-sr-only" : undefined}>{children}</span>
      )}
    </th>
  );
}

/** The rows. */
export function TableBody({ children }: { children?: React.ReactNode }) {
  return <tbody>{children}</tbody>;
}

export interface TableRowProps extends Omit<React.ComponentProps<"tr">, "className" | "onClick"> {
  /** The row is checked, or its details are open beside the table. */
  selected?: boolean;
}

/** One row. To open something, put a `TableRowLink` in its main cell. */
export function TableRow({ selected, ...props }: TableRowProps) {
  return <tr {...props} data-selected={selected ? "" : undefined} />;
}

// Set in a TableSkeleton: an empty cell draws a bar.
const SkeletonRow = createContext<number | null>(null);

export interface TableCellProps extends CellProps, Omit<React.ComponentProps<"td">, "align" | "className" | "width"> {}

/** One value. Text is cut to one line. */
export function TableCell({ align, secondary, children, ...props }: TableCellProps) {
  const row = useContext(SkeletonRow);
  return (
    <td {...props} data-align={align} data-secondary={secondary ? "" : undefined}>
      {row !== null && children == null ? <SkeletonBox width={`${50 + ((row * 23) % 35)}%`} /> : children}
    </td>
  );
}

export interface TableRowLinkProps extends useRender.ComponentProps<"a"> {
  /** Where the row goes. Without it the link is a button: give it `onClick`. */
  href?: string;
}

/** The name of the row, as the link or the button that opens it. A click anywhere on the row follows it. */
export function TableRowLink({ render, ...props }: TableRowLinkProps) {
  return useRender({
    defaultTagName: props.href ? "a" : "button",
    render,
    props: { ...(!props.href && !render && { type: "button" }), ...props, className: "oi-table-link" } as Record<string, unknown>,
  });
}

export interface TableSkeletonProps {
  /** How many rows to draw: the size of a page, or what there was the last time. */
  rows?: number;
  /** The cells of one row, without their content: an empty `TableCell` per column. */
  children: React.ReactNode;
}

/** The rows of a first load, with the columns of the real ones. */
export function TableSkeleton({ rows = 5, children }: TableSkeletonProps) {
  return Array.from({ length: rows }, (_, i) => (
    <SkeletonRow.Provider key={i} value={i}>
      <tr aria-hidden>{children}</tr>
    </SkeletonRow.Provider>
  ));
}

export interface TableSelectColumnProps {
  /** Every row on screen is checked. */
  checked: boolean;
  /** Some of them are. */
  indeterminate?: boolean;
  /** Called when every row should be checked, or none. */
  onCheckedChange: (checked: boolean) => void;
  /** There is no row to check. */
  disabled?: boolean;
  /** What it checks. */
  label?: string;
}

/** The first column of a table with checkboxes: checks every row. Spread `selection.all` on it. */
export function TableSelectColumn({ label = "Select all rows", checked, indeterminate, onCheckedChange, disabled }: TableSelectColumnProps) {
  return (
    <th scope="col" className="oi-table-select">
      <Checkbox aria-label={label} checked={checked} indeterminate={indeterminate} disabled={disabled} onCheckedChange={(next) => onCheckedChange(next)} />
    </th>
  );
}

export interface TableSelectCellProps {
  /** What it checks, with the name of the row: "Select hero-banner.jpg". */
  label: string;
  /** The row is checked. */
  checked: boolean;
  /** Called with the new state, and whether Shift was held. */
  onCheckedChange: (checked: boolean, shift: boolean) => void;
  /** The row cannot be checked. */
  disabled?: boolean;
}

/** The checkbox of a row. Spread `selection.row(id)` on it. */
export function TableSelectCell({ label, checked, onCheckedChange, disabled }: TableSelectCellProps) {
  const shift = useRef(false);
  return (
    <td
      className="oi-table-select"
      // The checkbox clicks its hidden input in turn: only the click of the reader counts.
      onClickCapture={(event) => event.isTrusted && (shift.current = event.shiftKey)}
      // Shift and a click would also select the text in between.
      onMouseDown={(event) => event.shiftKey && event.preventDefault()}
    >
      <Checkbox aria-label={label} checked={checked} disabled={disabled} onCheckedChange={(next) => onCheckedChange(next, shift.current)} />
    </td>
  );
}

/** Which rows are checked. `ids` are the rows on screen, in their order: the ones checked on another page stay checked. */
export function useTableSelection(ids: string[], initial: string[] = []) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(initial));
  const anchor = useRef<string>(undefined);
  const count = ids.filter((id) => selected.has(id)).length;

  return {
    selected,
    clear: () => setSelected(new Set()),
    /** For `TableSelectColumn`. */
    all: {
      checked: ids.length > 0 && count === ids.length,
      indeterminate: count > 0 && count < ids.length,
      disabled: ids.length === 0,
      onCheckedChange: () =>
        setSelected((old) => {
          const next = new Set(old);
          for (const id of ids) count === ids.length ? next.delete(id) : next.add(id);
          return next;
        }),
    },
    /** For the `TableSelectCell` of a row. */
    row: (id: string) => ({
      checked: selected.has(id),
      onCheckedChange: (checked: boolean, shift: boolean) => {
        const from = shift ? anchor.current : undefined;
        anchor.current = id;
        setSelected((old) => selectRange(ids, old, id, checked, from));
      },
    }),
  };
}
