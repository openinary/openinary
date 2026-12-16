"use client";

import { Combobox as Base } from "@base-ui/react/combobox";
import { ChevronDown, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "./button";
import { cx } from "./cx";
import { findOption, flatten, isGrouped, OptionRow, type Option, type OptionGroup, type Options } from "./option";

export type { Option, OptionGroup, Options } from "./option";

interface ComboboxOwnProps<Value extends string | number> {
  /** The options, or groups of them: `{ label, items }`. Keep the array stable between renders. */
  items: Options<Value>;
  /** Shown while nothing is typed or picked. */
  placeholder?: string;
  /** Said in the list when nothing matches, or while a search runs. */
  empty?: React.ReactNode;
  /** Adds a `Create "…"` row when the text matches no label. Add the option and pick it: it needs a controlled `value`. */
  onCreate?: (label: string) => void;
  /** 28px or 24px tall. Both grow under a finger, and with their chips. */
  size?: "base" | "small";
  /** The name, when there is no `Field` around. */
  "aria-label"?: string;
  /** The id of the text that names it, when there is no `Field` around. */
  "aria-labelledby"?: string;
  /** Width, margin and position only. */
  className?: string;
}

export type ComboboxProps<Value extends string | number = string, Multiple extends boolean | undefined = false> = Omit<
  Base.Root.Props<Value, Multiple, Option<Value>>,
  "items" | "children" | "itemToStringLabel" | "itemToStringValue" | "isItemEqualToValue" | "highlightItemOnHover" | "grid" | "inline" | "virtualized" | "filteredItems"
> &
  ComboboxOwnProps<Value>;

// The value of the "Create" row. It never leaves this file.
const CREATE = "\0create";

/** One value, or several, from a list long enough to search. */
export function Combobox<Value extends string | number = string, Multiple extends boolean | undefined = false>({
  items,
  placeholder = "Search",
  empty = "No results",
  onCreate,
  size = "base",
  multiple,
  autoHighlight = true,
  onValueChange,
  onInputValueChange,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  className,
  ...props
}: ComboboxProps<Value, Multiple>) {
  const [query, setQuery] = useState("");
  const create = onCreate ? query.trim() : "";
  const collection = useMemo(() => {
    const known = flatten(items).some((o) => o.label.toLowerCase() === create.toLowerCase());
    const row = { value: CREATE as Value, label: create } satisfies Option<Value>;
    const all = !create || known ? items : isGrouped(items) ? [...items, { label: "", items: [row] }] : [...items, row];
    return Base.createItems(all as Option<Value>[], { getValue: (o) => o.value, getLabel: (o) => o.label });
  }, [items, create]);

  const input = (hint?: string) => (
    <Base.Input className="oi-box-input" placeholder={hint} aria-label={ariaLabel} aria-labelledby={ariaLabelledby} />
  );

  return (
    <Base.Root<Value, Multiple, Option<Value>>
      {...props}
      items={collection}
      multiple={multiple}
      autoHighlight={autoHighlight}
      onInputValueChange={(text, details) => {
        setQuery(text);
        onInputValueChange?.(text, details);
      }}
      onValueChange={(value, details) => {
        if ([value].flat().includes(CREATE as never)) onCreate?.(create);
        else onValueChange?.(value, details);
      }}
    >
      <Base.InputGroup className={cx("oi-box oi-root oi-combobox", className)} data-size={size} data-multiple={multiple ? "" : undefined}>
        {multiple ? (
          <Base.Value>
            {(value: Value[] | null) => (
              <Base.Chips className="oi-combobox-chips">
                {value?.map((v) => {
                  const { label } = findOption(items, v);
                  return (
                    <Base.Chip key={v} className="oi-combobox-chip" aria-label={label} aria-description="Press Delete to remove">
                      <span className="oi-truncate">{label}</span>
                      <Base.ChipRemove className="oi-combobox-remove" aria-label={`Remove ${label}`}>
                        <X />
                      </Base.ChipRemove>
                    </Base.Chip>
                  );
                })}
                {input(value?.length ? undefined : placeholder)}
              </Base.Chips>
            )}
          </Base.Value>
        ) : (
          input(placeholder)
        )}
        <span className="oi-box-slot">
          {!multiple && !props.required && <Base.Clear render={<Button variant="ghost" icon={<X />} aria-label="Clear" />}>{null}</Base.Clear>}
          <Base.Trigger render={<Button variant="ghost" icon={<ChevronDown />} aria-label="Show the list" />} />
        </span>
      </Base.InputGroup>
      <Base.Portal>
        <Base.Positioner className="oi-positioner" align="start" sideOffset={4} collisionPadding={8}>
          <Base.Popup className="oi-popup oi-root oi-option-popup">
            <Base.Empty>
              <div className="oi-combobox-empty">{empty}</div>
            </Base.Empty>
            <Base.List className="oi-combobox-list">
              {(entry: Option<Value> | OptionGroup<Value>) =>
                "items" in entry ? (
                  <Base.Group key={entry.label} items={entry.items} className="oi-option-group">
                    {entry.label && <Base.GroupLabel className="oi-group-label">{entry.label}</Base.GroupLabel>}
                    <Base.Collection>{item}</Base.Collection>
                  </Base.Group>
                ) : (
                  item(entry)
                )
              }
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}

const item = (option: Option<string | number>) => (
  <Base.Item key={option.value} value={option.value} disabled={option.disabled} className="oi-row">
    {option.value === CREATE ? (
      <>
        <Plus />
        <span className="oi-row-label">Create “{option.label}”</span>
      </>
    ) : (
      <OptionRow option={option} Indicator={Base.ItemIndicator} />
    )}
  </Base.Item>
);
