"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "./cx";

const format = (n: number) => n.toLocaleString("en-US");

interface PaginationOwnProps extends Omit<React.ComponentProps<"nav">, "children"> {
  /** The page on screen. The first one is 1. */
  page: number;
  /** How many rows there are in all. */
  total: number;
  /** How many rows a page holds. */
  pageSize: number;
  /** What the rows are, in the plural: `files`. Shown after the count. */
  unit?: string;
  /** Names the navigation. Change it when a page has two. */
  "aria-label"?: string;
  /** Width, margin and position only. */
  className?: string;
}

export type PaginationProps = PaginationOwnProps &
  (
    | {
        /** Called with the page to show. */
        onPageChange: (page: number) => void;
        /** The address of a page. The arrows become links that open in a new tab. */
        href?: (page: number) => string;
      }
    | { onPageChange?: undefined; href: (page: number) => string }
  );

/** Which rows are on screen, and the way to the others. */
export function Pagination({ page, total, pageSize, unit, onPageChange, href, className, ...props }: PaginationProps) {
  const count = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), count);

  const step = (target: number, label: string, icon: React.ReactNode) => {
    const props = { className: "oi-pagination-step oi-focus", "aria-label": label };
    // At an end the button stays focusable: it was pressed to get there, and the focus must not be lost.
    if (target < 1 || target > count)
      return (
        <button {...props} type="button" aria-disabled>
          {icon}
        </button>
      );
    const follow = (e: React.MouseEvent) => {
      if (!onPageChange) return;
      // A new tab, a new window: the browser's job.
      if (href && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
      e.preventDefault();
      onPageChange(target);
    };
    return href ? (
      <a {...props} href={href(target)} onClick={follow}>
        {icon}
      </a>
    ) : (
      <button {...props} type="button" onClick={follow}>
        {icon}
      </button>
    );
  };

  return (
    <nav aria-label="Pagination" {...props} className={cx("oi-pagination oi-root", className)}>
      <p className="oi-pagination-count" role="status">
        {total === 0 ? "Showing 0" : `Showing ${format((current - 1) * pageSize + 1)} to ${format(Math.min(current * pageSize, total))} of ${format(total)}`}
        {unit && ` ${unit}`}
      </p>
      <div className="oi-pagination-steps">
        {step(current - 1, "Previous page", <ChevronLeft className="oi-flip" />)}
        <span className="oi-pagination-page">
          <span className="oi-sr-only">Page </span>
          {format(current)} / {format(count)}
        </span>
        {step(current + 1, "Next page", <ChevronRight className="oi-flip" />)}
      </div>
    </nav>
  );
}
