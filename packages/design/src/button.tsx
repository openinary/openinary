"use client";

import { Button as Base } from "@base-ui/react/button";
import { isValidElement } from "react";
import { cx } from "./cx";
import { Spinner } from "./spinner";

export type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "danger" | "danger-secondary" | "danger-ghost";
export type ButtonSize = "base" | "small";

interface ButtonOwnProps {
  /** The weight of the action. One `primary` per view. `danger` is for the button that destroys, in a dialog: the one that opens the dialog is `danger-secondary`, or `danger-ghost` in a footer. */
  variant?: ButtonVariant;
  /** 28px or 25px tall. Both grow under a finger. */
  size?: ButtonSize;
  /** After the label: an arrow, or the chevron of a button that opens a menu. */
  iconEnd?: React.ReactNode;
  /** A `<Kbd>` after the label. It binds nothing: add `aria-keyshortcuts` and the handler. */
  shortcut?: React.ReactNode;
  /** A request is running: a spinner covers the label, clicks stop, focus and width stay. Pass it from the first render, even `false`. */
  loading?: boolean;
  /** Looks on: blue when `secondary`, pressed when `ghost`. Visual only: add `aria-pressed` or `aria-current`. */
  active?: boolean;
  /** Width, margin and position only. */
  className?: string;
}

/** With a label, or with an icon and the name that replaces it. */
type ButtonContent =
  | {
      /** The label: a verb, sentence case. */
      children: Exclude<React.ReactNode, undefined | null | boolean>;
      /** Before the label, or alone in an icon-only button. */
      icon?: React.ReactNode;
    }
  | { children?: undefined; icon: React.ReactNode; "aria-label": string };

export type ButtonProps = Omit<Base.Props, "children" | "className" | "focusableWhenDisabled"> &
  ButtonOwnProps &
  ButtonContent;

/** The only button: any action, icon-only included. */
export function Button({
  variant = "secondary",
  size = "base",
  icon,
  iconEnd,
  shortcut,
  loading,
  active,
  disabled,
  className,
  children,
  ...props
}: ButtonProps) {
  // Base UI announces whatever it renders as a button: a link stays a link. `to` is a router's href.
  const target = isValidElement<{ href?: unknown; to?: unknown }>(props.render) && (props.render.props.href ?? props.render.props.to);
  return (
    <Base
      {...(target ? { role: "link" } : {})}
      {...props}
      disabled={disabled || loading}
      // A button that starts loading keeps the focus it was pressed with.
      focusableWhenDisabled={!!loading && !disabled}
      aria-busy={loading || undefined}
      data-variant={variant}
      data-size={size}
      data-icon-only={children == null ? "" : undefined}
      data-active={active ? "" : undefined}
      className={cx("oi-button oi-root oi-focus", className)}
    >
      {icon}
      {children != null && <span className="oi-button-label">{children}</span>}
      {iconEnd}
      {shortcut && (
        <span className="oi-button-shortcut" aria-hidden>
          {shortcut}
        </span>
      )}
      {loading && <Spinner className="oi-button-spinner" size={14} label={null} />}
      {/* A live region only speaks if it was there first: pass `loading` from the first render, even false. */}
      {loading !== undefined && (
        <span className="oi-sr-only" role="status">
          {loading ? "Loading" : ""}
        </span>
      )}
    </Base>
  );
}
