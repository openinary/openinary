import { cx } from "./cx";

export interface DividerProps extends Omit<React.ComponentProps<"hr">, "children"> {
  /** `vertical` goes in a flex row, as tall as the row. */
  orientation?: "horizontal" | "vertical";
  /** A word or two in the middle of a horizontal line: "or". */
  label?: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** A hairline between two blocks. */
export function Divider({ orientation = "horizontal", label, className, ...props }: DividerProps) {
  // A separator has no text of its own for a screen reader: with a label it is plain text.
  if (label != null && orientation === "horizontal")
    return (
      <div {...(props as React.ComponentProps<"div">)} className={cx("oi-divider oi-root", className)} data-label="">
        <span>{label}</span>
      </div>
    );
  return (
    <hr
      {...props}
      className={cx("oi-divider", className)}
      data-orientation={orientation}
      aria-orientation={orientation === "vertical" ? "vertical" : undefined}
    />
  );
}
