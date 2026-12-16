"use client";

import { OTPField as Base } from "@base-ui/react/otp-field";
import { Fragment } from "react";
import { cx } from "./cx";

export interface OTPInputProps extends Omit<Base.Root.Props, "className" | "render" | "style" | "children" | "length"> {
  /** How many characters the code has. */
  length?: number;
  /** Cuts the code in two with a dash after this many characters, as it is printed in the email. */
  groupAfter?: number;
  /** Width, margin and position only. */
  className?: string;
}

/** A one-time code, one box per character. Put it in a `Field`, which names it. */
export function OTPInput({ length = 6, groupAfter, className, ...props }: OTPInputProps) {
  return (
    // A code reads left to right in every language.
    <Base.Root {...props} length={length} dir="ltr" className={cx("oi-otp-input oi-root", className)}>
      {Array.from({ length }, (_, i) => (
        <Fragment key={i}>
          {groupAfter != null && i === groupAfter && <span className="oi-otp-input-dash" aria-hidden />}
          <Base.Input className="oi-otp-input-slot" aria-label={i ? `Character ${i + 1} of ${length}` : undefined} />
        </Fragment>
      ))}
    </Base.Root>
  );
}
