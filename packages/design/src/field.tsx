"use client";

import { Field as Base } from "@base-ui/react/field";
import { cx } from "./cx";

export interface FieldProps extends Omit<Base.Root.Props, "className" | "render" | "children" | "invalid"> {
  /** The name of the field. Always visible: a placeholder is not a label. */
  label: React.ReactNode;
  /** Keeps the label for screen readers only, when the context already names the field. */
  hideLabel?: boolean;
  /** Shows "Optional" at the end of the label row. */
  optional?: boolean;
  /** What to type, or what it changes. The error takes its place. */
  description?: React.ReactNode;
  /** What is wrong and how to fix it. Marks the control invalid. */
  error?: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
  /** One control: Input, Textarea, Select, Combobox, Number input, OTP input, Slider. */
  children: React.ReactNode;
}

/** A label, a control, and the line under it, wired together for screen readers. */
export function Field({ label, hideLabel, optional, description, error, className, children, ...props }: FieldProps) {
  return (
    <Base.Root {...props} invalid={error ? true : undefined} className={cx("oi-field oi-root", className)}>
      <div className={hideLabel ? "oi-sr-only" : "oi-field-head"}>
        <Base.Label className="oi-field-label">{label}</Base.Label>
        {optional && <span className="oi-field-optional">Optional</span>}
      </div>
      {children}
      {error ? (
        <Base.Error match className="oi-field-error">
          {error}
        </Base.Error>
      ) : (
        <>
          {/* What the browser or `validate` found, when no `error` is passed. */}
          <Base.Error className="oi-field-error" />
          {description && <Base.Description className="oi-field-description">{description}</Base.Description>}
        </>
      )}
    </Base.Root>
  );
}
