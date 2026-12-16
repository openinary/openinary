import { ArrowUpRight } from "lucide-react";
import { cloneElement } from "react";
import { cx } from "./cx";

export interface LinkProps extends React.ComponentProps<"a"> {
  /** `accent` in text. `quiet` takes the color around it: in a footer, a table, an alert. */
  tone?: "accent" | "quiet";
  /** Another site, in a new tab: adds the arrow, and says so to screen readers. */
  external?: boolean;
  /** The link of your router, in place of the `<a>`: `render={<RouterLink to="/buckets" />}`. */
  render?: React.ReactElement<React.ComponentProps<"a">>;
  /** Margin, position and text size. */
  className?: string;
}

/** A link in text. It takes the size of the text around it. */
export function Link({ tone = "accent", external, render = <a />, className, children, ...props }: LinkProps) {
  return cloneElement(
    render,
    {
      ...(external && { target: "_blank", rel: "noreferrer" }),
      ...props,
      ...render.props,
      className: cx("oi-link oi-root oi-focus", className, render.props.className),
      "data-tone": tone,
    } as React.ComponentProps<"a">,
    children ?? render.props.children,
    external && (
      <span key="external" className="oi-link-external">
        {/* Holds the arrow on the line of the last word. */}
        {"⁠"}
        <ArrowUpRight className="oi-link-arrow oi-flip" aria-hidden />
        <span className="oi-sr-only"> (opens in a new tab)</span>
      </span>
    ),
  );
}
