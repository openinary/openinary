import { Check } from "lucide-react";

/** One choice of a Select or a Combobox. */
export interface Option<Value extends string | number = string> {
  value: Value;
  label: string;
  icon?: React.ReactNode;
  description?: React.ReactNode;
  end?: React.ReactNode;
  disabled?: boolean;
}

export interface OptionGroup<Value extends string | number = string> {
  label: string;
  items: readonly Option<Value>[];
}

export type Options<Value extends string | number = string> = readonly Option<Value>[] | readonly OptionGroup<Value>[];

export const isGrouped = <V extends string | number>(items: Options<V>): items is readonly OptionGroup<V>[] => items.length > 0 && "items" in items[0];

/** The options of a list, groups or not. */
export const flatten = <V extends string | number>(items: Options<V>): readonly Option<V>[] => (isGrouped(items) ? items.flatMap((g) => g.items) : items);

/** What a value shows. One that left the list shows itself: an empty control would lie. */
export const findOption = <V extends string | number>(items: Options<V>, value: V): Option<V> =>
  flatten(items).find((o) => o.value === value) ?? { value, label: String(value) };

/** @internal The inside of a row. `Indicator` is the one of the list it is in. */
export function OptionRow({ option, Indicator }: { option: Option<string | number>; Indicator: React.ElementType }) {
  return (
    <>
      {option.icon}
      <span className="oi-option-text">
        <span className="oi-truncate">{option.label}</span>
        {option.description != null && <span className="oi-option-description">{option.description}</span>}
      </span>
      {option.end != null && <span className="oi-option-end">{option.end}</span>}
      <span className="oi-row-check">
        <Indicator render={<Check />} />
      </span>
    </>
  );
}
