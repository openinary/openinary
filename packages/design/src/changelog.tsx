import { cx } from "./cx";

export interface ChangelogProps extends React.ComponentProps<"div"> {
  /** `ChangelogEntry`s, the latest first. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** A timeline of releases: the date on one side of the rail, what changed on the other. */
export function Changelog({ className, ...props }: ChangelogProps) {
  return <div {...props} className={cx("oi-changelog oi-root", className)} />;
}

// UTC, or a release dated the 14th shows the 13th west of London, and the
// server and the browser disagree.
const DATE = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

export interface ChangelogEntryProps extends Omit<React.ComponentProps<"article">, "title" | "className"> {
  /** The day it shipped: `2026-12-14`. */
  date: string;
  /** Replaces the formatted date: another language, or "Coming next". */
  dateLabel?: React.ReactNode;
  /** What the release is about, in a few words. */
  title: React.ReactNode;
  /** Makes the title a link: the release page, or `#v0-12-0` with the same `id`. */
  href?: string;
  /** The version, as you tag it: `v0.12.0`. */
  version?: string;
  /** What kind of change: `Badge`s, at the end of the title row. */
  tags?: React.ReactNode;
  /** The rank of the title among the headings of the page. */
  level?: 2 | 3 | 4;
  /** The notes: paragraphs, lists, images, code. */
  children?: React.ReactNode;
}

/** One release. Give it an `id` to link to it. */
export function ChangelogEntry({ date, dateLabel, title, href, version, tags, level = 2, children, ...props }: ChangelogEntryProps) {
  const Heading = `h${level}` as const;
  return (
    <article {...props} className="oi-changelog-entry">
      {/* The title is read first; the grid shows the date before it. */}
      <div className="oi-changelog-content">
        <div className="oi-changelog-head">
          <Heading className="oi-changelog-title">
            {href ? (
              <a href={href} className="oi-focus">
                {title}
              </a>
            ) : (
              title
            )}
          </Heading>
          {version && <span className="oi-changelog-version">{version}</span>}
          {tags && <span className="oi-changelog-tags">{tags}</span>}
        </div>
        {children != null && <div className="oi-changelog-body">{children}</div>}
      </div>
      <div className="oi-changelog-side">
        <time className="oi-changelog-date" dateTime={date}>
          {dateLabel ?? DATE.format(new Date(date))}
        </time>
      </div>
    </article>
  );
}
