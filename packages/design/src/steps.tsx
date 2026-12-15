import { cx } from "./cx";

export interface StepsProps extends Omit<React.ComponentProps<"ol">, "className"> {
  /** `timeline`: a line joins the numbers. `divided`: rows with a rule between them, in a card. */
  variant?: "timeline" | "divided";
  /** The number of the first step, when the list continues another one. */
  start?: number;
  /** `Step`s, in order. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** A procedure: what to do, in order. */
export function Steps({ variant = "timeline", start = 1, className, style, ...props }: StepsProps) {
  return (
    <ol
      // `role`: Safari forgets a list whose numbers are drawn another way.
      role="list"
      {...props}
      start={start}
      className={cx("oi-steps oi-root", className)}
      data-variant={variant}
      style={{ ...style, "--_start": start - 1 } as React.CSSProperties}
    />
  );
}

export interface StepProps extends Omit<React.ComponentProps<"li">, "title" | "className"> {
  /** What to do: a verb first. Pass an `<h3 id>` to put it in the outline of the page. */
  title: React.ReactNode;
  /** In place of the number: a check for what is done, the icon of the thing. */
  icon?: React.ReactNode;
  /** How: text, code, a picture. */
  children?: React.ReactNode;
}

/** One step. The number is counted, never typed. */
export function Step({ title, icon, children, ...props }: StepProps) {
  return (
    <li {...props} className="oi-step">
      <span className="oi-step-mark" data-icon={icon ? "" : undefined}>
        {icon}
      </span>
      <div className="oi-step-content">
        <div className="oi-step-title">{title}</div>
        {children != null && <div className="oi-step-body">{children}</div>}
      </div>
    </li>
  );
}
