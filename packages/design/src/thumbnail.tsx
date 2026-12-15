"use client";

import { FileImage, FileText, Film, Folder, ImageOff, Play } from "lucide-react";
import { useState } from "react";
import { SkeletonBox } from "skullet/react";
import { cx } from "./cx";
import { formatDuration } from "./duration";

export type ThumbnailKind = "image" | "video" | "file" | "folder";

const ICONS = { image: FileImage, video: Film, file: FileText, folder: Folder };

export interface ThumbnailProps extends Omit<React.ComponentProps<"span">, "children"> {
  /** The preview, an image even for a video. Without it, or while it loads, the icon of the kind shows. */
  src?: string;
  /** What the file is. */
  kind?: ThumbnailKind;
  /** What the picture shows. Leave it out when the name of the file is beside it. */
  alt?: string;
  /** 26px for a table row, 40px for a list, or a square tile as wide as its container. */
  size?: "small" | "base" | "tile";
  /** `cover` fills the box, `contain` shows the whole picture. */
  fit?: "cover" | "contain";
  /** The length of a video, in seconds. Written on a `tile`. */
  duration?: number;
  /** Width, margin and position only. */
  className?: string;
}

/** The preview of one file, from a table row to a grid tile. */
export function Thumbnail({ src, kind = "image", alt = "", size = "small", fit = "cover", duration, className, ...props }: ThumbnailProps) {
  // Of which URL we know the end: another `src` starts again from loading.
  const [seen, setSeen] = useState<{ src: string; ok: boolean }>();
  const state = !src ? "none" : seen?.src !== src ? "loading" : seen.ok ? "loaded" : "broken";
  const Icon = state === "broken" ? ImageOff : ICONS[kind];

  return (
    <span {...props} className={cx("oi-thumbnail oi-root", className)} data-size={size} data-kind={kind} data-fit={fit} data-state={state}>
      {state !== "loaded" &&
        (state === "loading" && size === "tile" ? (
          <SkeletonBox className="oi-thumbnail-wait" width="100%" height="100%" radius={0} />
        ) : (
          <span className="oi-thumbnail-icon" {...(alt ? { role: "img", "aria-label": alt } : { "aria-hidden": true })}>
            <Icon />
          </span>
        ))}
      {src && state !== "broken" && (
        <img
          // A new element per URL: the old picture never stands for the new file.
          key={src}
          src={src}
          alt={alt}
          loading="lazy"
          draggable={false}
          // A cached picture can be there before React listens.
          ref={(img) => {
            if (img?.complete && state === "loading") setSeen({ src, ok: img.naturalWidth > 0 });
          }}
          onLoad={() => setSeen({ src, ok: true })}
          onError={() => setSeen({ src, ok: false })}
        />
      )}
      {kind === "video" && size === "tile" && state === "loaded" && (
        <span className="oi-thumbnail-mark">
          <Play aria-hidden />
          {duration !== undefined && formatDuration(duration)}
        </span>
      )}
    </span>
  );
}
