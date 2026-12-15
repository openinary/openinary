"use client";

import { CopyIcon, useCopy } from "./copy";
import { cx } from "./cx";

export interface ColorPaletteProps extends React.ComponentProps<"ul"> {
  /** `ColorTile`s. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** The colors of a brand or of a theme, to look at and to copy. */
export function ColorPalette({ className, ...props }: ColorPaletteProps) {
  return <ul role="list" {...props} className={cx("oi-palette oi-root", className)} />;
}

export interface ColorTileProps {
  /** What people call it: "Accent". */
  name: string;
  /** What a click copies, as it is shown: `#2257c7`, `--oi-accent`. */
  value: string;
  /** Any CSS color, when `value` is not one: `var(--oi-accent)`. */
  color?: string;
}

/** One color. A click copies its value. */
export function ColorTile({ name, value, color = value }: ColorTileProps) {
  const [copied, copy] = useCopy();
  return (
    <li className="oi-palette-item">
      <button type="button" className="oi-palette-tile oi-focus" aria-label={`Copy ${name}, ${value}`} onClick={() => copy(value)}>
        <span className="oi-palette-swatch" style={{ "--_color": color } as React.CSSProperties} />
        <span className="oi-palette-name oi-truncate">{name}</span>
        <span className="oi-palette-value">
          <span className="oi-truncate" dir="ltr">
            {value}
          </span>
          <CopyIcon copied={copied} />
        </span>
      </button>
    </li>
  );
}
