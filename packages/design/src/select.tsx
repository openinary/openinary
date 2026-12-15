"use client";

import { Select as Base } from "@base-ui/react/select";
import { ChevronDown } from "lucide-react";
import { cx } from "./cx";
import { findOption, isGrouped, OptionRow, type Option, type Options } from "./option";

export type { Option, OptionGroup, Options } from "./option";

interface SelectOwnProps<Value extends string | number, Multiple extends boolean | undefined> {
  /** The options, or groups of them: `{ label, items }`. */
  items: Options<Value>;
  /** Called with the value that was picked, or the whole array when `multiple`. */
  onValueChange?: (value: Multiple extends true ? Value[] : Value, details: Base.Root.ChangeEventDetails) => void;
  /** Shown while nothing is picked. */
  placeholder?: string;
  /** Before the value, inside the box: an icon or a word such as `Sort by`. */
  start?: React.ReactNode;
  /** 28px or 25px tall. Both grow under a finger. */
  size?: "base" | "small";
  /** The edge of the box the list lines up with, when the list is wider. */
  align?: Base.Positioner.Props["align"];
  /** The name, when there is no `Field` around. */
  "aria-label"?: string;
  /** The id of the text that names it, when there is no `Field` around. */
  "aria-labelledby"?: string;
  /** Width, margin and position only. */
  className?: string;
}

export type SelectProps<Value extends string | number = string, Multiple extends boolean | undefined = false> = Omit<
  Base.Root.Props<Value, Multiple>,
  "items" | "children" | "onValueChange" | "itemToStringLabel" | "itemToStringValue" | "isItemEqualToValue" | "highlightItemOnHover"
> &
  SelectOwnProps<Value, Multiple>;

/** One value, or several, from a short list. A bottom sheet at 640px and under. */
export function Select<Value extends string | number = string, Multiple extends boolean | undefined = false>({
  items,
  onValueChange,
  placeholder = "Select",
  start,
  size = "base",
  align = "start",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  className,
  ...props
}: SelectProps<Value, Multiple>) {
  return (
    // Base UI types the value as nullable for lists that hold a null option. Ours cannot.
    <Base.Root {...props} onValueChange={onValueChange as Base.Root.Props<Value, Multiple>["onValueChange"]}>
      <Base.Trigger className={cx("oi-box oi-root oi-select", className)} data-size={size} aria-label={ariaLabel} aria-labelledby={ariaLabelledby}>
        {start != null && <span className="oi-box-slot">{start}</span>}
        <Base.Value className="oi-select-value">
          {(value: Value | Value[] | null) => {
            const picked = (value == null ? [] : [value].flat()).map((v) => findOption(items, v as Value));
            return (
              <>
                {picked.length === 1 && picked[0].icon}
                <span className="oi-truncate">{picked.map((o) => o.label).join(", ") || placeholder}</span>
              </>
            );
          }}
        </Base.Value>
        <ChevronDown className="oi-select-chevron" />
      </Base.Trigger>
      <Base.Portal>
        <Base.Backdrop className="oi-backdrop oi-sheet-backdrop" />
        <Base.Positioner className="oi-positioner" data-sheet="" align={align} sideOffset={4} collisionPadding={8} alignItemWithTrigger={false}>
          <Base.Popup className="oi-popup oi-root oi-option-popup">
            <Base.List className="oi-list">
              {isGrouped(items)
                ? items.map((group) => (
                    <Base.Group key={group.label} className="oi-option-group">
                      <Base.GroupLabel className="oi-group-label">{group.label}</Base.GroupLabel>
                      {group.items.map(item)}
                    </Base.Group>
                  ))
                : items.map(item)}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}

const item = (option: Option<string | number>) => (
  <Base.Item key={option.value} value={option.value} label={option.label} disabled={option.disabled} className="oi-row">
    <OptionRow option={option} Indicator={Base.ItemIndicator} />
  </Base.Item>
);
