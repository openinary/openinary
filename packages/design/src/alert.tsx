import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { Button } from "./button";
import { cx } from "./cx";

const ICONS = { neutral: Info, info: Info, success: CircleCheck, warning: CircleAlert, danger: CircleAlert };

export interface AlertProps extends Omit<React.ComponentProps<"div">, "title"> {
  /** What kind of message it is. `danger` is for what failed, `warning` for what will. */
  tone?: "neutral" | "info" | "success" | "warning" | "danger";
  /** What happened, in one line. Leave it out when one sentence of `children` says it all. */
  title?: React.ReactNode;
  /** Replaces the icon of the tone: `<Spinner label={null} />` for work in progress, `null` for none. */
  icon?: React.ReactNode;
  /** One or two small `Button`s that fix it. They go under the text when there is no room. */
  actions?: React.ReactNode;
  /** Shows the close button. You stop rendering the alert. */
  onDismiss?: () => void;
  /** The details, and what to do next. */
  children?: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** A message that stays in the page, next to what it is about. */
export function Alert({ tone = "neutral", title, icon, actions, onDismiss, children, className, ...props }: AlertProps) {
  const Icon = ICONS[tone];
  return (
    <div {...props} className={cx("oi-alert oi-root", className)} data-tone={tone}>
      {icon !== null && (
        <span className="oi-alert-icon" aria-hidden>
          {icon ?? <Icon />}
        </span>
      )}
      <div className="oi-alert-content">
        <div className="oi-alert-text">
          {title != null && <div className="oi-alert-title">{title}</div>}
          {children != null && <div className="oi-alert-body">{children}</div>}
        </div>
        {actions && <div className="oi-alert-actions">{actions}</div>}
      </div>
      {onDismiss && <Button className="oi-alert-close" variant="ghost" size="small" icon={<X />} aria-label="Dismiss" onClick={onDismiss} />}
    </div>
  );
}
