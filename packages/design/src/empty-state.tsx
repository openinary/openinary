import { cx } from "./cx";

export interface EmptyStateProps extends Omit<React.ComponentProps<"div">, "title"> {
  /** What is not there, as a fact: "No files in this bucket". */
  title: React.ReactNode;
  /** Why, and what to do about it. One or two sentences. */
  description?: React.ReactNode;
  /** The thing that is missing: a bucket, a key, a person. */
  icon?: React.ReactNode;
  /** The `Button` that fills it, and at most one more. */
  actions?: React.ReactNode;
  /** `small` fits a table body or a menu: no icon square, less air. */
  size?: "base" | "small";
  /** The heading level of the title, to fit the outline of the page. */
  level?: 2 | 3 | 4 | 5 | 6;
  /** Width, height, margin and position only. */
  className?: string;
}

/** What a list shows when it has nothing. */
export function EmptyState({ title, description, icon, actions, size = "base", level = 3, className, ...props }: EmptyStateProps) {
  const Heading = `h${level}` as const;
  return (
    <div {...props} className={cx("oi-empty oi-root", className)} data-size={size}>
      {icon && (
        <span className="oi-empty-icon" aria-hidden>
          {icon}
        </span>
      )}
      <Heading className="oi-empty-title">{title}</Heading>
      {description && <p className="oi-empty-description">{description}</p>}
      {actions && <div className="oi-empty-actions">{actions}</div>}
    </div>
  );
}
