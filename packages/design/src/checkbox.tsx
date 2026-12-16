"use client";

import { Checkbox as Base } from "@base-ui/react/checkbox";
import { CheckboxGroup as BaseGroup } from "@base-ui/react/checkbox-group";
import { Check, Minus } from "lucide-react";
import { Choice, type ChoiceLabel } from "./choice";
import { cx } from "./cx";

interface CheckboxOwnProps {
  /** Some of what it stands for is checked: draws a dash. It wins over `checked`. */
  indeterminate?: boolean;
  /** In a `CheckboxGroup` with `allValues`: checks and unchecks all of them. */
  parent?: boolean;
  /** Width, margin and position only. */
  className?: string;
}

export type CheckboxProps = Omit<Base.Root.Props, "className" | "render" | "children" | "indeterminate" | "parent" | "nativeButton"> &
  CheckboxOwnProps &
  ChoiceLabel;

/** A choice that is on or off, saved with the rest of the form. */
export function Checkbox({ label, description, className, ...props }: CheckboxProps) {
  return (
    <Choice
      label={label}
      description={description}
      className={className}
      control={(wiring) => (
        <Base.Root {...props} {...wiring} className={cx("oi-checkbox oi-root oi-focus", wiring.className)}>
          <Base.Indicator
            className="oi-checkbox-mark"
            keepMounted
            render={(p, { indeterminate }) => <span {...p}>{indeterminate ? <Minus /> : <Check />}</span>}
          />
        </Base.Root>
      )}
    />
  );
}

export interface CheckboxGroupProps extends Omit<BaseGroup.Props, "className" | "render"> {
  /** Width, margin and position only. */
  className?: string;
}

/** Several checkboxes that make one value. In a `Field`, which names it; alone, it needs an `aria-label`. */
export function CheckboxGroup({ className, ...props }: CheckboxGroupProps) {
  return <BaseGroup {...props} className={cx("oi-choice-group oi-root", className)} />;
}
