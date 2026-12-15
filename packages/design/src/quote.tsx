import { cx } from "./cx";

export interface QuoteProps extends Omit<React.ComponentProps<"figure">, "children" | "className"> {
  /** `rule`: a line at the start, inside a text. `card`: a box of its own, for a testimonial. */
  variant?: "rule" | "card";
  /** The words, without quotation marks. Several paragraphs: one `<p>` each. */
  children: React.ReactNode;
  /** Who said it, or where it was written. */
  author?: React.ReactNode;
  /** After the author: a role, a company, a date. */
  role?: string;
  /** Before the author: a small `Avatar`. */
  avatar?: React.ReactNode;
  /** The URL of the source. The author links to it. */
  cite?: string;
  /** Width, margin and position only. */
  className?: string;
}

/** Someone else's words, with who said them. */
export function Quote({ variant = "rule", children, author, role, avatar, cite, className, ...props }: QuoteProps) {
  return (
    <figure {...props} className={cx("oi-quote oi-root", className)} data-variant={variant}>
      <blockquote className="oi-quote-text" cite={cite}>
        {children}
      </blockquote>
      {author && (
        <figcaption className="oi-quote-by">
          {avatar}
          <span>
            {cite ? (
              <a href={cite} className="oi-quote-author oi-focus">
                {author}
              </a>
            ) : (
              <span className="oi-quote-author">{author}</span>
            )}
            {role && <span>, {role}</span>}
          </span>
        </figcaption>
      )}
    </figure>
  );
}
