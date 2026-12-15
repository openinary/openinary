import { cx } from "./cx";

export interface ButtonGroupProps extends React.ComponentProps<"div"> {
  /** What the buttons do together: "Publish options". */
  "aria-label": string;
  /** `Button`s of the same variant and size, as direct children. */
  children: React.ReactNode;
  /** Margin and position only. */
  className?: string;
}

/** Buttons joined into one control: a split button, previous and next. */
export function ButtonGroup({ className, ...props }: ButtonGroupProps) {
  return <div role="group" {...props} className={cx("oi-button-group", className)} />;
}
