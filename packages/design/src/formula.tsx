import { cx } from "./cx";

export interface FormulaProps extends Omit<React.ComponentProps<"span">, "children" | "dangerouslySetInnerHTML"> {
  /** On its own line, centered, in a box that scrolls when it is too wide. Without it, the formula sits in the sentence. */
  block?: boolean;
  /** MathML as a string, from your build or your server. Inserted as is: never pass markup you did not make. */
  html?: string;
  /** MathML as elements, when it is not a string. */
  children?: React.ReactNode;
  /** What a block says, for screen readers that do not read maths: "Megapixels equal width times height over one million". */
  label?: string;
  /** Width, margin and position only. */
  className?: string;
}

/** A place for a formula written in MathML. The browser draws it: no library, no font to load. */
export function Formula({ block, html, children, label, className, ...props }: FormulaProps) {
  const Tag = block ? "div" : "span";
  return (
    <Tag
      // Maths reads left to right in every language the product speaks.
      dir="ltr"
      {...(block && { role: "group", "aria-label": label ?? "Formula", tabIndex: 0 })}
      {...(props as React.HTMLAttributes<HTMLElement>)}
      className={cx("oi-formula", block && "oi-root oi-focus", className)}
      data-block={block ? "" : undefined}
      // MathML written in our code or made by our build: see the `html` prop.
      // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml
      {...(html != null ? { dangerouslySetInnerHTML: { __html: html } } : { children })}
    />
  );
}
