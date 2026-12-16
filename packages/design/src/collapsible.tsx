"use client";

import { Collapsible as Base } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import { cx } from "./cx";

/** Holds the open state, in a plain `<div>`. */
export const Collapsible: typeof Base.Root = Base.Root;

export interface CollapsibleTriggerProps extends Omit<Base.Trigger.Props, "className"> {
  /** Your own button, in place of the chevron and the text: `render={<Button>Details</Button>}`. */
  render?: React.ReactElement;
  /** Width, margin and position only. */
  className?: string;
}

/** Opens and closes the content. A chevron and a label, unless `render` brings a button. */
export function CollapsibleTrigger({ render, className, children, ...props }: CollapsibleTriggerProps) {
  if (render) return <Base.Trigger {...props} className={className} render={render} />;
  return (
    <Base.Trigger {...props} className={cx("oi-collapsible-trigger oi-root oi-focus", className)}>
      <ChevronRight className="oi-collapsible-chevron" aria-hidden />
      <span className="oi-collapsible-label">{children}</span>
    </Base.Trigger>
  );
}

export interface CollapsibleContentProps extends Omit<Base.Panel.Props, "className" | "render"> {
  /** Width, margin and position only. */
  className?: string;
}

/** What the trigger shows and hides. */
export function CollapsibleContent({ className, children, ...props }: CollapsibleContentProps) {
  return (
    <Base.Panel {...props} className={cx("oi-collapsible-content oi-root", className)}>
      <div className="oi-collapsible-body">{children}</div>
    </Base.Panel>
  );
}
