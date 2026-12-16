import { Check } from "lucide-react";
import { cx } from "./cx";

export interface ListProps extends Omit<React.ComponentProps<"ul">, "className"> {
  /** Counts the items: for an order, or to refer to one by its number. */
  numbered?: boolean;
  /** The first number, with `numbered`. */
  start?: number;
  /** `ListItem`s. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** A list in a text. Put a `List` inside a `ListItem` to nest it. */
export function List({ numbered, className, ...props }: ListProps) {
  const Tag = (numbered ? "ol" : "ul") as "ul";
  // `role`: Safari forgets a list whose markers are drawn another way.
  return <Tag role="list" {...props} className={cx("oi-bullets", className)} />;
}

export interface ListItemProps extends Omit<React.ComponentProps<"li">, "className"> {
  /** Replaces the marker with a check (`true`) or an empty circle (`false`). It is read out, and nobody can click it. */
  checked?: boolean;
  /** Text, links, code, or a nested `List`. */
  children: React.ReactNode;
}

/** One item. */
export function ListItem({ checked, children, ...props }: ListItemProps) {
  return (
    <li {...props} className="oi-bullets-item" data-checked={checked}>
      {checked !== undefined && (
        <>
          <span className="oi-bullets-mark" aria-hidden>
            {checked && <Check className="oi-icon" strokeWidth={3} />}
          </span>
          <span className="oi-sr-only">{checked ? "Done: " : "To do: "}</span>
        </>
      )}
      {children}
    </li>
  );
}
