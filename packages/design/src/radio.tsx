"use client";

import { Radio as Base } from "@base-ui/react/radio";
import { RadioGroup as BaseGroup } from "@base-ui/react/radio-group";
import { Choice, type ChoiceLabel } from "./choice";
import { cx } from "./cx";

export interface RadioGroupProps<Value = string> extends Omit<BaseGroup.Props<Value>, "className" | "render"> {
  /** `card` gives each choice a box, side by side when there is room. */
  variant?: "plain" | "card";
  /** Width, margin and position only. */
  className?: string;
}

/** One choice among a few that are all visible. In a `Field`, which names it; alone, it needs an `aria-label`. */
export function RadioGroup<Value = string>({ variant = "plain", className, ...props }: RadioGroupProps<Value>) {
  return <BaseGroup {...props} data-variant={variant} className={cx("oi-choice-group oi-root", className)} />;
}

interface RadioOwnProps {
  /** Width, margin and position only. */
  className?: string;
}

export type RadioProps<Value = string> = Omit<Base.Root.Props<Value>, "className" | "render" | "children" | "nativeButton"> & RadioOwnProps & ChoiceLabel;

/** One value of a `RadioGroup`. */
export function Radio<Value = string>({ label, description, className, ...props }: RadioProps<Value>) {
  return (
    <Choice
      label={label}
      description={description}
      className={className}
      control={(wiring) => (
        <Base.Root {...props} {...wiring} className={cx("oi-radio oi-root oi-focus", wiring.className)}>
          <Base.Indicator className="oi-radio-mark" keepMounted />
        </Base.Root>
      )}
    />
  );
}
