"use client";

import { Popover as Base } from "@base-ui/react/popover";
import { X } from "lucide-react";
import { Button } from "./button";
import { cx } from "./cx";
import { useMobile } from "./use-mobile";

/** Holds the open state. Renders nothing. */
export function Popover(props: Base.Root.Props) {
  // A bottom sheet covers the page, so it holds the focus and stops the scroll.
  const mobile = useMobile();
  return <Base.Root modal={mobile} {...props} />;
}

/** Opens the popover. Give it the button: `render={<Button>Filter</Button>}`. */
export const PopoverTrigger: typeof Base.Trigger = Base.Trigger;

/** Closes the popover. Give it the button: `render={<Button>Apply</Button>}`. */
export const PopoverClose: typeof Base.Close = Base.Close;

export interface PopoverContentProps extends Omit<Base.Popup.Props, "className" | "title"> {
  /** Names the popover, above its content. Without one, pass `aria-label`. */
  title?: React.ReactNode;
  /** One sentence under the title. */
  description?: React.ReactNode;
  /** The edge of the trigger the popover lines up with. */
  align?: Base.Positioner.Props["align"];
  /** The side it opens on. It flips when there is no room. */
  side?: Base.Positioner.Props["side"];
  className?: string;
}

/** The popup: 280px wide unless `className` says otherwise. A bottom sheet at 640px and under. */
export function PopoverContent({ title, description, align = "start", side = "bottom", className, children, ...props }: PopoverContentProps) {
  return (
    <Base.Portal>
      <Base.Backdrop className="oi-backdrop oi-sheet-backdrop" />
      <Base.Positioner className="oi-positioner" data-sheet="" align={align} side={side} sideOffset={4} collisionPadding={8}>
        <Base.Popup {...props} className={cx("oi-popup oi-popover oi-root", className)}>
          <div className="oi-popover-head" data-empty={title || description ? undefined : ""}>
            <div className="oi-popover-titles">
              {title && <Base.Title className="oi-popover-title">{title}</Base.Title>}
              {description && <Base.Description className="oi-popover-description">{description}</Base.Description>}
            </div>
            {/* Only on the sheet, which has no Escape key. */}
            <Base.Close className="oi-popover-close" render={<Button variant="ghost" size="small" icon={<X />} aria-label="Close" />} />
          </div>
          {children}
        </Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  );
}
