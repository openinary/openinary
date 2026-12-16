"use client";

import { Menu as Base } from "@base-ui/react/menu";
import { Check, ChevronRight } from "lucide-react";
import { cx } from "./cx";

/** Holds the open state. Renders nothing. */
export const Menu: typeof Base.Root = Base.Root;

/** Opens the menu. Give it the button: `render={<Button>Sort</Button>}`. */
export const MenuTrigger: typeof Base.Trigger = Base.Trigger;

export interface MenuContentProps extends Omit<Base.Popup.Props, "className" | "title"> {
  /** The edge of the trigger the menu lines up with. */
  align?: Base.Positioner.Props["align"];
  /** The side it opens on: under the trigger, or beside the row of a `MenuSub`. It flips when there is no room. */
  side?: Base.Positioner.Props["side"];
  /** The least it can measure, in pixels. */
  minWidth?: number;
  className?: string;
}

/** The popup. A bottom sheet at 640px and under. */
export function MenuContent({ align = "start", side, minWidth = 240, className, children, style, ...props }: MenuContentProps) {
  return (
    <Base.Portal>
      <Base.Backdrop className="oi-backdrop oi-sheet-backdrop" />
      <Base.Positioner className="oi-positioner" data-sheet="" align={align} side={side} sideOffset={4} collisionPadding={8}>
        <Base.Popup {...props} className={cx("oi-popup oi-root oi-list", className)} style={{ minWidth, ...(style as React.CSSProperties) }}>
          {children}
        </Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  );
}

export interface MenuItemProps extends Omit<Base.Item.Props, "className"> {
  /** Before the label. */
  icon?: React.ReactNode;
  /** A `<Kbd>` at the end of the row. */
  shortcut?: React.ReactNode;
  /** An action that destroys something. Put it last, after a separator. */
  danger?: boolean;
}

/** One action. For a link: `render={<a href="…" />}`. */
export function MenuItem({ icon, shortcut, danger, children, ...props }: MenuItemProps) {
  return (
    <Base.Item {...props} className="oi-row" data-danger={danger ? "" : undefined}>
      {icon}
      <span className="oi-row-label">{children}</span>
      {shortcut}
    </Base.Item>
  );
}

export interface MenuCheckboxItemProps extends Omit<Base.CheckboxItem.Props, "className"> {
  /** Before the label. */
  icon?: React.ReactNode;
}

/** A setting that is on or off. The menu stays open. */
export function MenuCheckboxItem({ icon, children, ...props }: MenuCheckboxItemProps) {
  return (
    <Base.CheckboxItem {...props} className="oi-row">
      {icon}
      <span className="oi-row-label">{children}</span>
      <span className="oi-row-check">
        <Base.CheckboxItemIndicator render={<Check />} />
      </span>
    </Base.CheckboxItem>
  );
}

/** One choice among several: holds the value of its `MenuRadioItem`s. */
export const MenuRadioGroup: typeof Base.RadioGroup = Base.RadioGroup;

export interface MenuRadioItemProps extends Omit<Base.RadioItem.Props, "className"> {
  /** Before the label. */
  icon?: React.ReactNode;
}

/** One value of a `MenuRadioGroup`. */
export function MenuRadioItem({ icon, children, ...props }: MenuRadioItemProps) {
  return (
    <Base.RadioItem {...props} className="oi-row">
      {icon}
      <span className="oi-row-label">{children}</span>
      <span className="oi-row-check">
        <Base.RadioItemIndicator render={<Check />} />
      </span>
    </Base.RadioItem>
  );
}

export interface MenuGroupProps extends Omit<Base.Group.Props, "className"> {
  /** The name of the group, above its rows. */
  label: React.ReactNode;
}

/** Rows under a name. */
export function MenuGroup({ label, children, ...props }: MenuGroupProps) {
  return (
    <Base.Group {...props}>
      <Base.GroupLabel className="oi-group-label">{label}</Base.GroupLabel>
      {children}
    </Base.Group>
  );
}

/** A hairline between two sets of rows. */
export function MenuSeparator() {
  return <Base.Separator className="oi-rule" />;
}

/** Holds a menu inside the menu: a `MenuSubTrigger`, then a `MenuContent`. */
export const MenuSub: typeof Base.SubmenuRoot = Base.SubmenuRoot;

export interface MenuSubTriggerProps extends Omit<Base.SubmenuTrigger.Props, "className"> {
  /** Before the label. */
  icon?: React.ReactNode;
}

/** The row that opens a `MenuSub`. */
export function MenuSubTrigger({ icon, children, ...props }: MenuSubTriggerProps) {
  return (
    <Base.SubmenuTrigger {...props} className="oi-row">
      {icon}
      <span className="oi-row-label">{children}</span>
      <ChevronRight className="oi-flip" />
    </Base.SubmenuTrigger>
  );
}
