import { Check, CircleAlert } from "lucide-react";
import { cx } from "./cx";

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

/** A type of file, or a tone. */
export type BadgeSquare = "image" | "video" | "file" | "folder" | Exclude<BadgeTone, "neutral">;

const SQUARES: Record<BadgeSquare, string> = {
  image: "kind-image",
  video: "kind-video",
  file: "kind-file",
  folder: "kind-folder",
  info: "accent",
  success: "success",
  warning: "warning",
  danger: "danger-text",
};

export interface BadgeProps extends Omit<React.ComponentProps<"span">, "children"> {
  /** What the status means. `neutral` for a type, a format, a name. */
  tone?: BadgeTone;
  /** 22px with an edge, or 18px without one, for a row or next to a title. */
  size?: "base" | "small";
  /** Before the label, in the color of the tone. */
  icon?: React.ReactNode;
  /** A dot before the label. Pass a tone to color only the dot: `dot="success"`. */
  dot?: boolean | BadgeTone;
  /** A small colored square before the label, with the `icon` in it, in white. With no icon it is a check, or an exclamation mark for `warning` and `danger`. */
  square?: BadgeSquare;
  /** Hashes, formats and paths: the mono face. */
  mono?: boolean;
  /** One or two words. It is cut when there is no room. */
  children: React.ReactNode;
  /** Margin and position only. */
  className?: string;
}

/** A static label: a status, a type, a count. It does nothing on click. */
export function Badge({ tone = "neutral", size = "base", icon, dot, square, mono, className, children, ...props }: BadgeProps) {
  return (
    <span {...props} className={cx("oi-badge oi-root", className)} data-tone={tone} data-size={size} data-mono={mono ? "" : undefined}>
      {dot && <span className="oi-badge-dot" data-tone={dot === true ? undefined : dot} aria-hidden />}
      {square ? (
        <span className="oi-badge-square" style={{ "--_square": `var(--oi-${SQUARES[square]})` } as React.CSSProperties} aria-hidden>
          {icon ?? (square === "warning" || square === "danger" ? <CircleAlert /> : <Check />)}
        </span>
      ) : (
        icon
      )}
      <span className="oi-truncate">{children}</span>
    </span>
  );
}
