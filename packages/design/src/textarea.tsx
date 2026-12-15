"use client";

import { Field } from "@base-ui/react/field";
import { cx } from "./cx";

export interface TextareaProps extends Omit<React.ComponentProps<"textarea">, "className" | "style" | "value" | "defaultValue" | "children"> {
  /** The text, when the screen holds it. */
  value?: string;
  /** The text it starts with. */
  defaultValue?: string;
  /** Called with the text on every change. */
  onValueChange?: (value: string) => void;
  /** Its height when empty, in lines. */
  rows?: number;
  /** It grows with the text up to this many lines, then scrolls. */
  maxRows?: number;
  /** JSON, headers and keys: the mono face. */
  mono?: boolean;
  /** Width, margin and position of the box only. */
  className?: string;
}

/** Several lines of text. Put it in a `Field`, which names it. */
export function Textarea({ rows = 3, maxRows = 12, mono, className, ...props }: TextareaProps) {
  return (
    <span
      className={cx("oi-box oi-root oi-textarea", className)}
      data-mono={mono ? "" : undefined}
      style={{ "--_rows": rows, "--_max-rows": Math.max(rows, maxRows) } as React.CSSProperties}
    >
      {/* Base UI types its control as an input: the props are the ones of the textarea it renders. */}
      <Field.Control {...(props as Field.Control.Props)} className="oi-box-input" render={<textarea rows={rows} />} />
    </span>
  );
}
