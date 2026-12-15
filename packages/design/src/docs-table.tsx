"use client";

import { useId } from "react";
import { CopyButton } from "./copy";
import { cx } from "./cx";
import { MiddleTruncation } from "./middle-truncation";

export interface DocsTableProps extends Omit<React.ComponentProps<"table">, "className"> {
  /** What the table lists. It names the table for screen readers. */
  caption: React.ReactNode;
  /** Keeps the caption for screen readers only, when a heading just above says the same. */
  hideCaption?: boolean;
  /** Keeps the first column in view while the others scroll: a comparison with many columns. */
  pinned?: boolean;
  /** A plain `<thead>` and `<tbody>`. Cells take `data-align="end"` for numbers. */
  children: React.ReactNode;
  /** Width, margin and position of the box only. */
  className?: string;
}

/** A static table for reading: options, limits, a comparison. It scrolls sideways when it runs out of room. */
export function DocsTable({ caption, hideCaption, pinned, className, children, ...props }: DocsTableProps) {
  const id = useId();
  return (
    <div className={cx("oi-docs-table oi-root", className)} data-pinned={pinned ? "" : undefined}>
      <div id={id} className={hideCaption ? "oi-sr-only" : "oi-docs-table-caption"}>
        {caption}
      </div>
      {/* Focusable: the arrows scroll it. */}
      <div className="oi-docs-table-scroll oi-focus" role="region" aria-labelledby={id} tabIndex={0}>
        <table {...props} aria-labelledby={id}>
          {children}
        </table>
      </div>
    </div>
  );
}

export interface DocsTableValueProps {
  /** The exact text that is copied: a key, a URL, a variable name. */
  value: string;
  /** What the button says: "Copy the API host". */
  label?: string;
}

/** A value to copy in a cell: mono, cut in the middle when it is long. */
export function DocsTableValue({ value, label = `Copy ${value}` }: DocsTableValueProps) {
  return (
    <span className="oi-docs-table-value">
      <MiddleTruncation end={8}>{value}</MiddleTruncation>
      <CopyButton text={value} label={label} />
    </span>
  );
}
