"use client";

import { Avatar as Base } from "@base-ui/react/avatar";
import { Children, isValidElement } from "react";
import { cx } from "./cx";
import { initials } from "./initials";

const PERSON = (
  <svg viewBox="0 0 128 128" className="oi-avatar-glyph" aria-hidden>
    <circle cx="64" cy="54" r="21" />
    <path d="M22 128v-8a32 32 0 0 1 32-32h20a32 32 0 0 1 32 32v8z" />
  </svg>
);
const WORKSPACE = (
  <svg viewBox="0 0 128 128" className="oi-avatar-glyph" aria-hidden>
    <path
      fillRule="evenodd"
      d="M44 30h40a6 6 0 0 1 6 6v56a6 6 0 0 0 6 6H32a6 6 0 0 0 6-6V36a6 6 0 0 1 6-6zM56 98v-8a8 8 0 0 1 16 0v8zM50 44h9v9h-9zM69 44h9v9h-9zM50 60h9v9h-9zM69 60h9v9h-9z"
    />
  </svg>
);

export interface AvatarProps extends Omit<React.ComponentProps<"span">, "children"> {
  /** Who it is. Read by screen readers, and the source of the initials. */
  name: string;
  /** The photo or the logo. The fallback shows until it loads, and when it fails. */
  src?: string | null;
  /** A round person, or the square mark of a workspace. */
  kind?: "person" | "workspace";
  /** What stands in for a missing image: the drawing, or the initials when several are side by side. */
  fallback?: "icon" | "initials";
  /** The side, in pixels. 24 alone, the size of the group in an `AvatarGroup`. */
  size?: number;
  /** The name is written next to it: screen readers skip the avatar. */
  decorative?: boolean;
  /** Margin and position only. */
  className?: string;
}

/** The face of a person or of a workspace. */
export function Avatar({ name, src, kind = "person", fallback = "icon", size, decorative, className, style, ...props }: AvatarProps) {
  return (
    <Base.Root
      {...props}
      {...(decorative || !name.trim() ? { "aria-hidden": true } : { role: "img", "aria-label": name })}
      className={cx("oi-avatar oi-root", className)}
      data-kind={kind}
      style={{ ...style, ...(size && { "--oi-avatar": `${size}px` }) } as React.CSSProperties}
    >
      {src && <Base.Image src={src} alt="" referrerPolicy="no-referrer" className="oi-avatar-image" />}
      <Base.Fallback className="oi-avatar-fallback">
        {(fallback === "initials" && initials(name)) || (kind === "person" ? PERSON : WORKSPACE)}
      </Base.Fallback>
    </Base.Root>
  );
}

export interface AvatarGroupProps extends React.ComponentProps<"div"> {
  /** Who they are together: "Members of Marketing". */
  "aria-label": string;
  /** How many faces to show. The rest becomes a count. */
  max?: number;
  /** The side of every avatar, in pixels. */
  size?: number;
  /** `Avatar`s, the most relevant first. */
  children: React.ReactNode;
  /** Margin and position only. */
  className?: string;
}

/** Avatars that overlap, and a count for the ones that do not fit. */
export function AvatarGroup({ max = 4, size = 24, className, style, children, ...props }: AvatarGroupProps) {
  const all = Children.toArray(children);
  // "+1" takes the room of the face it hides: show the face.
  const shown = all.length > max + 1 ? all.slice(0, max) : all;
  const names = all.slice(shown.length).map((child) => (isValidElement<AvatarProps>(child) ? child.props.name : ""));
  const list = names.slice(0, 20).join(", ") + (names.length > 20 ? "..." : "");
  return (
    <div
      role="group"
      {...props}
      className={cx("oi-avatar-group oi-root", className)}
      style={{ ...style, "--oi-avatar": `${size}px` } as React.CSSProperties}
    >
      {shown}
      {names.length > 0 && (
        <span className="oi-avatar oi-avatar-more" role="img" aria-label={`${names.length} more: ${list}`} title={list}>
          {names.length > 99 ? "99+" : `+${names.length}`}
        </span>
      )}
    </div>
  );
}
