"use client";

import { useState } from "react";
import { cx } from "./cx";
import { toHex } from "./hex";
import { Input, type InputProps } from "./input";

export interface ColorPickerProps extends Omit<InputProps, "value" | "defaultValue" | "onValueChange" | "type" | "mono" | "start"> {
  /** The color, in any hex form, or `""` for none. Makes it controlled. */
  value?: string;
  /** The color it starts with, when it is not controlled. */
  defaultValue?: string;
  /** Called with `#RRGGBB`, or `""` when the text is emptied. Also while a finger moves in the browser's picker. */
  onValueChange?: (value: string) => void;
  /** Colors to pick in one click, under the field. */
  presets?: string[];
}

/** A color: a swatch that opens the browser's own picker, and the hex beside it. Put it in a `Field`. */
export function ColorPicker({ value, defaultValue = "", onValueChange, presets, placeholder = "#RRGGBB", disabled, className, onBlur, onKeyDown, ...props }: ColorPickerProps) {
  const [own, setOwn] = useState(defaultValue);
  // What is being typed. It becomes a color on blur or Enter.
  const [draft, setDraft] = useState<string | null>(null);
  const color = toHex(value ?? own) ?? "";

  const set = (next: string) => {
    setDraft(null);
    setOwn(next);
    if (next !== color) onValueChange?.(next);
  };
  /** Text that is not a color goes back to the last one. */
  const commit = () => draft !== null && set(draft.trim() ? (toHex(draft) ?? color) : "");

  return (
    <div className={cx("oi-color-picker oi-root", className)}>
      <Input
        {...props}
        mono
        spellCheck={false}
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        value={draft ?? color}
        onValueChange={setDraft}
        onBlur={(event) => {
          commit();
          onBlur?.(event);
        }}
        onKeyDown={(event) => {
          // The first Enter reads the color, the next one submits the form.
          if (event.key === "Enter" && draft !== null && draft !== color) {
            event.preventDefault();
            commit();
          }
          if (event.key === "Escape" && draft !== null) {
            event.stopPropagation();
            setDraft(null);
          }
          onKeyDown?.(event);
        }}
        start={
          <span className="oi-color-swatch" data-empty={color ? undefined : ""} style={{ "--_color": color || undefined } as React.CSSProperties}>
            <input type="color" aria-label="Open the color picker" value={color || "#000000"} disabled={disabled} onChange={(event) => set(event.target.value.toUpperCase())} />
          </span>
        }
      />
      {presets && presets.length > 0 && (
        <div className="oi-color-presets" role="group" aria-label="Presets">
          {presets.map((preset) => {
            const hex = toHex(preset) ?? "";
            return (
              <button
                key={preset}
                type="button"
                className="oi-color-preset oi-focus"
                aria-label={hex}
                aria-pressed={hex === color}
                title={hex}
                disabled={disabled}
                style={{ "--_color": hex } as React.CSSProperties}
                onClick={() => set(hex)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
