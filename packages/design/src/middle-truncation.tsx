import { cx } from "./cx";
import { splitEnd } from "./split-end";

export interface MiddleTruncationProps extends Omit<React.ComponentProps<"span">, "children"> {
  /** The whole text, as one string. */
  children: string;
  /** How many characters of the end always stay: enough for the extension and what tells two files apart. */
  end?: number;
  /** Width, margin and position only. The type comes from around it. */
  className?: string;
}

/** One line of text that loses its middle when it is too long: `summer-campa…-banner.jpg`. For file names, paths, URLs and keys. */
export function MiddleTruncation({ children, end = 12, className, ...props }: MiddleTruncationProps) {
  const [first, last] = splitEnd(children, end);
  return (
    <span title={children} dir="auto" {...props} className={cx("oi-middle", className)}>
      {/* What is read, selected, copied and found: the whole text, see-through, over what is drawn. */}
      <span className="oi-middle-text">{children}</span>
      <span className="oi-middle-part" data-text={first} aria-hidden />
      {last && <span className="oi-middle-part" data-text={last} aria-hidden />}
    </span>
  );
}
