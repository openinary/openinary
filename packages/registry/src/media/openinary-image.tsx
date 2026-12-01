"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { MediaStatusOverlay } from "@/components/openinary/media-status-overlay";
import {
  useOpeninaryMedia,
  type OpeninaryMediaState,
} from "@/components/openinary/use-openinary-media";

export interface OpeninaryImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> {
  /** An Openinary delivery URL, e.g. https://cdn.example.com/t/w_800,f_webp/photo.jpg */
  src: string;
  /** Classes for the wrapper that holds the image and its loading state. */
  containerClassName?: string;
  /** Show the label, progress and ETA while the transformation is generated. Default true. */
  showProgress?: boolean;
  /** Give up after this long waiting for a transformation. Default 15 minutes. */
  timeoutMs?: number;
  /** Called whenever the loading state changes. */
  onStatusChange?: (state: OpeninaryMediaState) => void;
}

/**
 * An `<img>` for Openinary URLs that never shows a broken image while a new
 * transformation is generated: it shows a placeholder (with progress) instead
 * and swaps the image in as soon as it is ready. A cached URL loads like a
 * plain `<img>`, with no extra request.
 *
 * Set `width` and `height` (or size the wrapper with `containerClassName`) so
 * the placeholder takes the image's room.
 */
export function OpeninaryImage({
  src,
  alt,
  className,
  containerClassName,
  showProgress = true,
  timeoutMs,
  onStatusChange,
  onLoad,
  onError,
  width,
  height,
  style,
  ...props
}: OpeninaryImageProps) {
  const media = useOpeninaryMedia(src, { timeoutMs });
  const { state } = media;

  const statusListener = React.useRef(onStatusChange);
  statusListener.current = onStatusChange;
  React.useEffect(() => {
    statusListener.current?.(state);
  }, [state]);

  const ready = state.status === "ready";
  const aspectRatio =
    width !== undefined && height !== undefined ? `${width} / ${height}` : undefined;

  return (
    <span
      className={cn(
        "relative inline-block overflow-hidden align-middle",
        !ready && "min-h-16 min-w-16",
        containerClassName,
      )}
      style={!ready && aspectRatio ? { aspectRatio } : undefined}
      data-status={state.status}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={`${src}#${media.attempt}`}
        ref={media.ref}
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={cn("transition-opacity duration-300", !ready && "opacity-0", className)}
        style={style}
        onLoad={(event) => {
          media.onLoad();
          onLoad?.(event);
        }}
        onError={(event) => {
          media.onError();
          onError?.(event);
        }}
        {...props}
      />
      <MediaStatusOverlay
        state={state}
        kind="image"
        showDetails={showProgress}
        onRetry={media.retry}
      />
    </span>
  );
}
