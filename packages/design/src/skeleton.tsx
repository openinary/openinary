"use client";

import { SkeletonBox as Box, Skeleton as Skullet } from "skullet/react";
import { cx } from "./cx";

export interface SkeletonProps {
  /** Draws the skeleton over the content, and fades the content in when it is over. */
  loading: boolean;
  /** Remembers the last shape under this key: the next visit waits with as many rows as there were. */
  id?: string;
  /** What screen readers hear while it loads: "Loading members". */
  label?: string;
  /** What will be there, drawn with what is known. Skullet measures it, and nobody sees it until it is loaded. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** Wraps what is loading. Skullet lays it out unseen and draws a bar for each line of text, a block for each image and control. */
export function Skeleton(props: SkeletonProps) {
  return <Skullet {...props} />;
}

export interface SkeletonBoxProps {
  /** Pixels, or a part of the container such as `60%`. */
  width: number | string;
  /** In pixels. Under the height of a line, it sits in the middle of one. */
  height?: number;
  /** The corners, in pixels. */
  radius?: number;
  /** Margin and position only. */
  className?: string;
}

/** One bar, for a value that comes later than what is around it. It moves in step with every other skeleton. */
export function SkeletonBox({ width, height = 11, radius = 4, className }: SkeletonBoxProps) {
  // The part is of the line: the bar fills it.
  const part = typeof width === "string" && width.endsWith("%");
  return (
    <span className={cx("oi-skeleton-line", className)} style={part ? { width } : undefined} aria-hidden>
      <Box className="oi-skeleton-box" width={part ? "100%" : width} height={height} radius={radius} />
    </span>
  );
}
