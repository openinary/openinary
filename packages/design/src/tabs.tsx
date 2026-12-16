"use client";

import { Tabs as Base } from "@base-ui/react/tabs";
import { useEffect, useRef } from "react";
import { cx } from "./cx";

export interface TabsProps extends Omit<Base.Root.Props, "className" | "render" | "orientation"> {
  /** Width, margin and position only. */
  className?: string;
}

/** Views of the same thing, one at a time. Holds which one is open: always pass `defaultValue` or `value`. */
export function Tabs({ className, ...props }: TabsProps) {
  return <Base.Root {...props} className={cx("oi-tabs oi-root", className)} />;
}

export interface TabsListProps extends Omit<Base.List.Props, "className" | "render"> {
  /** What the tabs switch between: "File details". */
  "aria-label": string;
  /** `underline` heads a page or a panel. `segmented` is a compact track, inside a card or a toolbar. */
  variant?: "underline" | "segmented";
  /** Margin and position only. */
  className?: string;
}

/** The row of tabs. It scrolls sideways when they do not fit. */
export function TabsList({ variant = "underline", className, children, ...props }: TabsListProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Opened on a tab that is out of sight, from a link for example: bring it in.
  // By hand, because scrollIntoView would also move the page.
  useEffect(() => {
    const list = ref.current;
    const tab = list?.querySelector<HTMLElement>("[data-active]");
    if (list && tab) list.scrollLeft = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
  }, []);

  if (variant === "segmented")
    return (
      <Base.List {...props} ref={ref} className={cx("oi-segments oi-root", className)} data-variant={variant}>
        {children}
      </Base.List>
    );
  return (
    <div className={cx("oi-tabs-bar", className)} data-variant={variant}>
      <Base.List {...props} ref={ref} className="oi-tabs-list">
        {children}
        <Base.Indicator className="oi-tabs-indicator" renderBeforeHydration />
      </Base.List>
    </div>
  );
}

export interface TabsTabProps extends Omit<Base.Tab.Props, "className"> {
  /** Before the label. */
  icon?: React.ReactNode;
  /** How many things the view holds, after the label. */
  count?: React.ReactNode;
}

/** One tab. Its `value` is the one of the `TabsPanel` it opens. */
export function TabsTab({ icon, count, children, ...props }: TabsTabProps) {
  return (
    <Base.Tab {...props} className="oi-tabs-tab oi-segment oi-focus">
      {icon}
      <span className="oi-truncate">{children}</span>
      {count != null && <span className="oi-tabs-count">{count}</span>}
    </Base.Tab>
  );
}

export interface TabsPanelProps extends Omit<Base.Panel.Props, "className" | "render"> {
  /** Width, margin and position only. */
  className?: string;
}

/** The view of one tab, 16px under the row. */
export function TabsPanel({ className, ...props }: TabsPanelProps) {
  return <Base.Panel {...props} className={cx("oi-tabs-panel oi-focus", className)} />;
}
