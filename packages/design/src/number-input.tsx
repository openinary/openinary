"use client";

import { NumberField as Base } from "@base-ui/react/number-field";
import { Minus, Plus } from "lucide-react";
import { Button } from "./button";
import { cx } from "./cx";

export interface NumberInputProps extends Omit<Base.Root.Props, "className" | "render" | "style" | "children" | "allowWheelScrub" | "smallStep" | "largeStep"> {
  /** Before the number, inside the box: an icon or a letter such as `W`. */
  start?: React.ReactNode;
  /** After the number, inside the box: its unit. */
  end?: React.ReactNode;
  /** The minus and plus buttons. Turn them off in tight rows: the arrow keys still step. */
  steppers?: boolean;
  /** Shown while it is empty, such as `Auto`. */
  placeholder?: string;
  /** 28px or 24px tall. Both grow under a finger. */
  size?: "base" | "small";
  /** The name, when there is no `Field` around. */
  "aria-label"?: string;
  /** Width, margin and position only. */
  className?: string;
}

/** A number that is typed or stepped: a width, a quality, a limit. Put it in a `Field`, which names it. */
export function NumberInput({
  start,
  end,
  steppers = true,
  placeholder,
  size = "base",
  "aria-label": ariaLabel,
  className,
  ...props
}: NumberInputProps) {
  const step = typeof props.step === "number" ? props.step : 1;
  return (
    // Base UI jumps by 10 and 0.1 whatever the step: a field of whole numbers would get decimals.
    <Base.Root {...props} smallStep={step} largeStep={step * 10} className={cx("oi-box oi-root oi-number-input", className)} data-size={size}>
      {start != null && <span className="oi-box-slot">{start}</span>}
      <Base.Input className="oi-box-input" placeholder={placeholder} aria-label={ariaLabel} />
      {end != null && <span className="oi-box-slot">{end}</span>}
      {steppers && (
        <span className="oi-box-slot oi-number-input-steppers">
          <Base.Decrement render={<Button variant="ghost" icon={<Minus />} aria-label="Decrease" />} />
          <Base.Increment render={<Button variant="ghost" icon={<Plus />} aria-label="Increase" />} />
        </span>
      )}
    </Base.Root>
  );
}
