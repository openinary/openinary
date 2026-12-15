import { cx } from "./cx";

export interface SectionHeaderProps extends Omit<React.ComponentProps<"div">, "title" | "children"> {
  /** The name of the section: two or three words. */
  title: React.ReactNode;
  /** A count or a period, next to the title: `12`, "Last 30 days". */
  meta?: React.ReactNode;
  /** At the end of the row: small `Button`s, a `SegmentedControl`, a `Link`. */
  actions?: React.ReactNode;
  /** Before the title. */
  icon?: React.ReactNode;
  /** The heading level, to fit the outline of the page. */
  level?: 2 | 3 | 4 | 5 | 6;
  /** Width, margin and position only. */
  className?: string;
}

/** The title row of a section, above a table, a card or a chart. */
export function SectionHeader({ title, meta, actions, icon, level = 2, className, ...props }: SectionHeaderProps) {
  const Heading = `h${level}` as const;
  return (
    <div {...props} className={cx("oi-section-header oi-root", className)}>
      {icon}
      <Heading className="oi-section-header-title">{title}</Heading>
      {meta != null && <span className="oi-section-header-meta">{meta}</span>}
      {actions && <div className="oi-section-header-actions">{actions}</div>}
    </div>
  );
}
