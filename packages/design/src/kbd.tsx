"use client";

import { useSyncExternalStore } from "react";
import { cx } from "./cx";

/** One key or a shortcut. `mod` is ⌘ on a Mac and Ctrl elsewhere. */
export type Key = "mod" | "shift" | "alt" | "enter" | "esc" | "up" | "down" | "left" | "right" | (string & {});

const MAC: Record<string, string> = { mod: "⌘", shift: "⇧", alt: "⌥", enter: "↵", esc: "Esc", up: "↑", down: "↓", left: "←", right: "→" };
const OTHER: Record<string, string> = { ...MAC, mod: "Ctrl", shift: "Shift", alt: "Alt", enter: "Enter" };

const never = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

export interface KbdProps extends Omit<React.ComponentProps<"kbd">, "children"> {
  /** The keys in the order they are pressed: `["mod", "K"]`. */
  keys: Key | Key[];
}

/** A keyboard shortcut hint. It binds nothing. */
export function Kbd({ keys, className, ...props }: KbdProps) {
  // The Mac form on the server: the hint swaps once on other platforms.
  const mac = useSyncExternalStore(never, isMac, () => true);
  const names = [keys].flat().map((k) => (mac ? MAC : OTHER)[k] ?? k);
  return (
    <kbd {...props} className={cx("oi-kbd", className)}>
      {names.join(mac ? "" : "+")}
    </kbd>
  );
}
