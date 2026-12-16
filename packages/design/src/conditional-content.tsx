import { useId } from "react";
import { cx } from "./cx";

export interface ConditionalContentProps extends Omit<React.ComponentProps<"div">, "title"> {
  /** Who it is for, in a few words: "Cloud only", "Self-hosted only", "Team plan". */
  title: React.ReactNode;
  /** Before the title. */
  icon?: React.ReactNode;
  /** At the end of the title row: why the others do not see it, or what they do instead. */
  note?: React.ReactNode;
  /** What only these readers need. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** Marks a passage that concerns only some readers. It draws the mark and hides nothing. */
export function ConditionalContent({ title, icon, note, children, className, ...props }: ConditionalContentProps) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} {...props} className={cx("oi-conditional oi-root", className)}>
      <div className="oi-conditional-head">
        <span id={id} className="oi-conditional-title">
          {icon}
          {title}
        </span>
        {note && <span className="oi-conditional-note">{note}</span>}
      </div>
      <div className="oi-conditional-body">{children}</div>
    </div>
  );
}
