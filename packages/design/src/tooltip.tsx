"use client";

import { Tooltip as Base } from "@base-ui/react/tooltip";
import { useId } from "react";
import { cx } from "./cx";

/** Shares one delay: after a first tooltip, the next ones open at once. Put it around the app, or a toolbar. */
export const TooltipProvider: typeof Base.Provider = Base.Provider;

export interface TooltipProps extends Pick<Base.Root.Props, "open" | "defaultOpen" | "onOpenChange" | "disabled"> {
  /** A few words: the name of an icon button, or a hint. Plain text, nothing to click. */
  content: React.ReactNode;
  /** A `<Kbd>` after the text. */
  shortcut?: React.ReactNode;
  /** The side it opens on. It flips when there is no room. */
  side?: Base.Positioner.Props["side"];
  /** The edge of the element it lines up with. */
  align?: Base.Positioner.Props["align"];
  /** Width only. */
  className?: string;
  /** One element that takes focus: a `Button`, a link, a trigger. */
  children: React.ReactElement<{ "aria-label"?: string }>;
}

/** A short label on hover and on keyboard focus. It never opens on a touch screen. */
export function Tooltip({ content, shortcut, side = "top", align = "center", className, children, ...props }: TooltipProps) {
  const id = useId();
  return (
    <Base.Root {...props}>
      {/* The text describes the element, unless it only repeats its name. */}
      <Base.Trigger render={children} aria-describedby={children.props["aria-label"] === content ? undefined : id} />
      <Base.Portal>
        <Base.Positioner className="oi-positioner" side={side} align={align} sideOffset={6} collisionPadding={8}>
          <Base.Popup id={id} role="tooltip" className={cx("oi-tooltip oi-root", className)}>
            {content}
            {shortcut}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
