"use client";

import { useId } from "react";
import { cx } from "./cx";

/** With a visible label, or with the name that replaces it. */
export type ChoiceLabel =
  | {
      /** What it turns on or picks. The whole row is clickable. */
      label: Exclude<React.ReactNode, undefined | null | boolean>;
      /** One line under the label: what it changes, or why it is disabled. */
      description?: React.ReactNode;
    }
  | { label?: undefined; description?: undefined; "aria-label": string }
  | { label?: undefined; description?: undefined; "aria-labelledby": string };

interface Wiring {
  className?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}

/** @internal The row of a Checkbox, a Radio and a Switch. Without a label, the control alone. */
export function Choice({
  label,
  description,
  className,
  control,
}: {
  label?: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  control: (wiring: Wiring) => React.ReactNode;
}) {
  const id = useId();
  if (label == null) return control({ className });
  return (
    <label className={cx("oi-choice oi-root", className)}>
      {/* Named by the label alone: the description is read after it, as a description. */}
      {control({ "aria-labelledby": `${id}l`, "aria-describedby": description != null ? `${id}d` : undefined })}
      <span className="oi-choice-text">
        <span id={`${id}l`} className="oi-choice-label">
          {label}
        </span>
        {description != null && (
          <span id={`${id}d`} className="oi-choice-description">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}
