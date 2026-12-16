"use client";

import { Switch as Base } from "@base-ui/react/switch";
import { Choice, type ChoiceLabel } from "./choice";
import { cx } from "./cx";

interface SwitchOwnProps {
  /** Width, margin and position only. */
  className?: string;
}

export type SwitchProps = Omit<Base.Root.Props, "className" | "render" | "children" | "nativeButton"> & SwitchOwnProps & ChoiceLabel;

/** A setting that applies as soon as it is flipped. With a label, a row with the switch at its end. */
export function Switch({ label, description, className, ...props }: SwitchProps) {
  return (
    <Choice
      label={label}
      description={description}
      className={className}
      control={(wiring) => (
        <Base.Root {...props} {...wiring} className={cx("oi-switch oi-root oi-focus", wiring.className)}>
          <Base.Thumb className="oi-switch-thumb" />
        </Base.Root>
      )}
    />
  );
}
