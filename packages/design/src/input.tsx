"use client";

import { Input as Base } from "@base-ui/react/input";
import { cx } from "./cx";

export interface InputProps extends Omit<Base.Props, "className" | "size" | "render"> {
  /** Before the text, inside the box: an icon or a short prefix such as `https://`. */
  start?: React.ReactNode;
  /** After the text, inside the box: a unit, a `Kbd`, or a small ghost `Button`. */
  end?: React.ReactNode;
  /** 28px or 25px tall. Both grow under a finger. */
  size?: "base" | "small";
  /** Keys, tokens and paths: the mono face. */
  mono?: boolean;
  /** Width, margin and position of the box only. */
  className?: string;
}

/** One line of text. Put it in a `Field`, which names it. */
export function Input({ start, end, size = "base", mono, className, style, ...props }: InputProps) {
  return (
    <span className={cx("oi-box oi-root", className)} data-size={size} data-mono={mono ? "" : undefined} style={style as React.CSSProperties}>
      {start != null && <span className="oi-box-slot">{start}</span>}
      <Base {...props} className="oi-box-input" />
      {end != null && <span className="oi-box-slot">{end}</span>}
    </span>
  );
}
