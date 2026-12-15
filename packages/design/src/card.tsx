import { cloneElement } from "react";
import { cx } from "./cx";

export interface CardProps extends Omit<React.ComponentProps<"div">, "title"> {
  /** The name of the thing. With `link`, it is also the name of the link. */
  title?: React.ReactNode;
  /** One or two sentences under the title. */
  description?: React.ReactNode;
  /** Before the title, in its own square. */
  icon?: React.ReactNode;
  /** An `<img>` across the top, cut to 16:9. Pass `alt=""` when the title says it. */
  image?: React.ReactNode;
  /** At the end of the title row: a `Badge`, or a small ghost `Button`. */
  actions?: React.ReactNode;
  /** Under a line, at the bottom: a count, a date, a button. */
  footer?: React.ReactNode;
  /** Makes the whole card one link: `<a href="/buckets/marketing" />`, or the link of your router. */
  link?: React.ReactElement<React.ComponentProps<"a">>;
  /** The heading level of the title, to fit the outline of the page. */
  level?: 2 | 3 | 4 | 5 | 6;
  /** Anything else, between the description and the footer. */
  children?: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** A box for one thing: a bucket, a setting, a plan. */
export function Card({ title, description, icon, image, actions, footer, link, level = 3, className, children, ...props }: CardProps) {
  const Heading = `h${level}` as const;
  const head = title != null || icon != null || actions != null;
  return (
    <div {...props} className={cx("oi-card oi-root", className)} data-link={link ? "" : undefined}>
      {image && <div className="oi-card-image">{image}</div>}
      <div className="oi-card-body">
        {head && (
          <div className="oi-card-head">
            {icon && (
              <span className="oi-card-icon" aria-hidden>
                {icon}
              </span>
            )}
            <div className="oi-card-titles">
              {title != null && (
                <Heading className="oi-card-title">
                  {/* Its ::after covers the card: one target, named by the title. */}
                  {link ? cloneElement(link, { className: cx("oi-card-link", link.props.className) }, title) : title}
                </Heading>
              )}
              {description && <p className="oi-card-description">{description}</p>}
            </div>
            {actions && <div className="oi-card-actions">{actions}</div>}
          </div>
        )}
        {children}
      </div>
      {footer && <div className="oi-card-footer">{footer}</div>}
    </div>
  );
}
