"use client";

import { CopyButton } from "./copy";
import { cx } from "./cx";

export interface DetailListProps extends React.ComponentProps<"dl"> {
  /** The width of the labels, in pixels. */
  labelWidth?: number;
  /** `DetailItem`s. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** The facts about one thing: a name and a value per line. */
export function DetailList({ labelWidth = 112, className, style, ...props }: DetailListProps) {
  return (
    <dl
      {...props}
      className={cx("oi-details oi-root", className)}
      style={{ ...style, "--oi-details-label": `${labelWidth}px` } as React.CSSProperties}
    />
  );
}

export interface DetailItemProps {
  /** The name of the fact: "Format". */
  label: React.ReactNode;
  /** The value: text, a `Badge`, a `Link`. `Not set` in words when there is none. */
  children: React.ReactNode;
  /** The exact text to copy. Shows the copy button. */
  copy?: string;
  /** Keys, hashes and paths: the mono face. */
  mono?: boolean;
  /** One line, cut at the end. Without it the value wraps. */
  truncate?: boolean;
}

/** One line of a `DetailList`. */
export function DetailItem({ label, children, copy, mono, truncate }: DetailItemProps) {
  return (
    <div className="oi-details-item">
      <dt>{label}</dt>
      <dd data-mono={mono ? "" : undefined}>
        <span
          className={truncate ? "oi-truncate" : "oi-details-value"}
          title={truncate ? (copy ?? (typeof children === "string" ? children : undefined)) : undefined}
        >
          {children}
        </span>
        {copy != null && <CopyButton className="oi-details-copy" text={copy} label={typeof label === "string" ? `Copy ${label}` : "Copy"} />}
      </dd>
    </div>
  );
}
