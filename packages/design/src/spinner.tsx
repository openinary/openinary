import { cx } from "./cx";

export interface SpinnerProps extends Omit<React.ComponentProps<"span">, "children"> {
  /** What is loading, for screen readers. `null` when the text next to it already says so. */
  label?: string | null;
  /** The side of the square, in pixels. */
  size?: number;
}

/** An indeterminate wait with no shape to show. */
export function Spinner({ label = "Loading", size = 16, className, style, ...props }: SpinnerProps) {
  return (
    <span
      {...props}
      className={cx("oi-spinner", className)}
      style={{ ...style, "--oi-spinner": `${size}px` } as React.CSSProperties}
      {...(label ? { role: "status", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}
