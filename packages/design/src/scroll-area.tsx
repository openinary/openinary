"use client";

import { ScrollArea as Base } from "@base-ui/react/scroll-area";
import { cx } from "./cx";

export interface ScrollAreaProps extends Omit<Base.Root.Props, "className" | "render"> {
  /** Names the area when the keyboard reaches it: "Folders". */
  "aria-label": string;
  /** The way it scrolls. Content keeps its own width sideways. */
  orientation?: "vertical" | "horizontal" | "both";
  /** Fades the edge that hides something. */
  fade?: boolean;
  /** Its size and position. It needs a limit: `h-60`, `max-h-80`, or `min-h-0 flex-1`. */
  className?: string;
}

/** A box that scrolls, with a thin scrollbar that is the same in every browser. */
export function ScrollArea({ orientation = "vertical", fade, className, children, "aria-label": label, ...props }: ScrollAreaProps) {
  const x = orientation !== "vertical";
  const y = orientation !== "horizontal";
  return (
    <Base.Root {...props} className={cx("oi-scroll oi-root", className)}>
      <Base.Viewport
        className="oi-scroll-viewport oi-focus"
        data-axis={orientation}
        data-fade={fade ? "" : undefined}
        role="region"
        aria-label={label}
      >
        <Base.Content className="oi-scroll-content" style={x ? undefined : { minWidth: 0 }}>
          {children}
        </Base.Content>
      </Base.Viewport>
      {y && <Bar orientation="vertical" />}
      {x && <Bar orientation="horizontal" />}
      {x && y && <Base.Corner />}
    </Base.Root>
  );
}

const Bar = ({ orientation }: { orientation: "vertical" | "horizontal" }) => (
  <Base.Scrollbar orientation={orientation} className="oi-scroll-bar">
    <Base.Thumb className="oi-scroll-thumb" />
  </Base.Scrollbar>
);
