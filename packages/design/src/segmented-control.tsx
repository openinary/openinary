"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup as Base } from "@base-ui/react/radio-group";
import { cx } from "./cx";

export interface SegmentedControlProps<Value extends string = string>
  extends Omit<Base.Props<Value>, "className" | "render" | "onValueChange"> {
  /** Called with the new value. */
  onValueChange?: (value: Value) => void;
  /** 28px or 25px tall. Both grow under a finger. */
  size?: "base" | "small";
  /** Width, margin and position only. With `w-full` the segments share the width. */
  className?: string;
}

/** One choice among two to five, all visible. Name it with `aria-label`, or put it in a `Field`. */
export function SegmentedControl<Value extends string = string>({ size = "base", onValueChange, className, ...props }: SegmentedControlProps<Value>) {
  return (
    <Base
      {...props}
      onValueChange={onValueChange && ((value) => onValueChange(value as Value))}
      className={cx("oi-segments oi-root", className)}
      data-size={size}
    />
  );
}

interface ItemOwnProps {
  /** What the group holds when this segment is chosen. */
  value: string;
  /** Cannot be chosen. */
  disabled?: boolean;
}

/** With a label, or with an icon and the name that replaces it. */
export type SegmentedControlItemProps = ItemOwnProps &
  (
    | {
        /** One or two words. */
        children: Exclude<React.ReactNode, undefined | null | boolean>;
        /** Before the label, or alone. */
        icon?: React.ReactNode;
      }
    | {
        children?: undefined;
        icon: React.ReactNode;
        /** Names a segment that has only an icon. */
        "aria-label": string;
      }
  );

/** One segment, a direct child of the `SegmentedControl`. */
export function SegmentedControlItem({ icon, children, ...props }: SegmentedControlItemProps) {
  return (
    <Radio.Root {...props} className="oi-segment oi-focus" data-icon-only={children == null ? "" : undefined}>
      {icon}
      {children != null && <span className="oi-truncate">{children}</span>}
    </Radio.Root>
  );
}
