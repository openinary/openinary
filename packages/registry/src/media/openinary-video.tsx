"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { MediaStatusOverlay } from "@/components/openinary/media-status-overlay";
import {
  useOpeninaryMedia,
  type OpeninaryMediaState,
} from "@/components/openinary/use-openinary-media";

export interface OpeninaryVideoProps
  extends Omit<React.VideoHTMLAttributes<HTMLVideoElement>, "src"> {
  /** An Openinary delivery URL, e.g. https://cdn.example.com/t/w_1280,q_auto/clip.mp4 */
  src: string;
  /** Classes for the wrapper that holds the video and its loading state. */
  containerClassName?: string;
  /** Show the label, progress and ETA while the transformation is generated. Default true. */
  showProgress?: boolean;
  /** Give up after this long waiting for a transformation. Default 15 minutes. */
  timeoutMs?: number;
  /** Called whenever the loading state changes. */
  onStatusChange?: (state: OpeninaryMediaState) => void;
}

/**
 * A `<video>` for Openinary URLs that never shows a broken player while a new
 * transformation is encoded: it shows the progress and ETA instead, and
 * starts the player (honouring `autoPlay`) as soon as the video is ready. A
 * cached URL loads like a plain `<video>`, with no extra request.
 *
 * Takes every `<video>` attribute. With `preload="none"` nothing is fetched
 * before playback, so no placeholder is shown until the user presses play.
 */
export function OpeninaryVideo({
  src,
  className,
  containerClassName,
  showProgress = true,
  timeoutMs,
  onStatusChange,
  onLoadedMetadata,
  onError,
  preload = "metadata",
  width,
  height,
  style,
  ...props
}: OpeninaryVideoProps) {
  const media = useOpeninaryMedia(src, { timeoutMs });
  const { state } = media;

  const statusListener = React.useRef(onStatusChange);
  statusListener.current = onStatusChange;
  React.useEffect(() => {
    statusListener.current?.(state);
  }, [state]);

  const ready = state.status === "ready";
  // Nothing is requested before play: there is nothing to wait for yet
  const hideUntilReady = !ready && !(preload === "none" && state.status === "loading");
  const aspectRatio =
    width !== undefined && height !== undefined ? `${width} / ${height}` : "16 / 9";

  return (
    <div
      className={cn("relative overflow-hidden", containerClassName)}
      style={hideUntilReady ? { aspectRatio } : undefined}
      data-status={state.status}
    >
      <video
        key={`${src}#${media.attempt}`}
        ref={media.ref}
        src={src}
        preload={preload}
        width={width}
        height={height}
        className={cn(
          "transition-opacity duration-300",
          hideUntilReady && "opacity-0",
          className,
        )}
        style={style}
        onLoadedMetadata={(event) => {
          media.onLoad();
          onLoadedMetadata?.(event);
        }}
        onError={(event) => {
          media.onError();
          onError?.(event);
        }}
        {...props}
      />
      {hideUntilReady && (
        <MediaStatusOverlay
          state={state}
          kind="video"
          showDetails={showProgress}
          onRetry={media.retry}
        />
      )}
    </div>
  );
}
