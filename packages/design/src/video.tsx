"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "./button";
import { Figure } from "./frame";

interface VideoFigure {
  /** A sunken box around the video. */
  frame?: boolean;
  /** Under the video. */
  caption?: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

export interface VideoProps extends VideoFigure, Omit<React.ComponentProps<"video">, "className" | "controls"> {
  /** What the video shows, for screen readers. */
  "aria-label": string;
  /** The file. For several formats, leave it out and pass `<source>`s as children. */
  src?: string;
  /** The picture before it plays. */
  poster?: string;
  /** In pixels, with `height`: the page keeps the room before the file loads. */
  width?: number | `${number}`;
  /** In pixels, with `width`. */
  height?: number | `${number}`;
  /** `<track kind="captions">` for what is said, and `<source>`s. */
  children?: React.ReactNode;
}

/** A video file with the controls of the browser: they know captions, full screen, casting and the keyboard. */
export function Video({ frame, caption, className, ...props }: VideoProps) {
  return (
    <Figure frame={frame} caption={caption} className={className}>
      {/* With a poster nothing loads before Play. */}
      <video preload={props.poster ? "none" : "metadata"} playsInline {...props} controls />
    </Figure>
  );
}

export interface VideoLoopProps extends VideoFigure, Omit<React.ComponentProps<"video">, "className" | "controls" | "autoPlay" | "loop" | "muted" | "children"> {
  /** What the loop shows, for screen readers. */
  "aria-label": string;
  /** The file. Without sound: nobody hears it. */
  src: string;
  /** The picture shown until it plays, and to who asked for less motion. */
  poster: string;
  /** In pixels, with `height`: the page keeps the room before the file loads. */
  width?: number | `${number}`;
  /** In pixels, with `width`. */
  height?: number | `${number}`;
}

/** A short silent clip that plays by itself, in place of a GIF. It stops out of view, and never starts under reduced motion. */
export function VideoLoop({ frame, caption, className, ...props }: VideoLoopProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  // The reader pressed pause: scrolling back does not start it again.
  const stopped = useRef(false);

  // Refused in a low-power mode: the poster and the button stay.
  const play = () => video.current?.play().catch(() => {});

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    stopped.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seen = new IntersectionObserver(([entry]) => (!entry?.isIntersecting ? el.pause() : stopped.current || play()), { threshold: 0.5 });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  return (
    <Figure frame={frame} caption={caption} className={className}>
      <video preload="none" {...props} ref={video} muted loop playsInline onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <Button
        className="oi-video-toggle"
        size="small"
        icon={playing ? <Pause /> : <Play />}
        aria-label={`${playing ? "Pause" : "Play"}: ${props["aria-label"]}`}
        onClick={() => {
          stopped.current = playing;
          if (playing) video.current?.pause();
          else play();
        }}
      />
    </Figure>
  );
}

export interface VideoEmbedProps extends VideoFigure {
  /** The address the host gives for its player, the `src` of its `<iframe>`. Not the page of the video. */
  src: string;
  /** The name of the video. It names the button, then the player. */
  title: string;
  /** The picture before the click, from your own site. */
  poster: string;
  /** Width over height. */
  ratio?: number;
}

/** A video on another host. Nothing of theirs loads, no cookie is set, until the reader presses play. */
export function VideoEmbed({ src, title, poster, ratio = 16 / 9, ...figure }: VideoEmbedProps) {
  const [on, setOn] = useState(false);
  const url = `${src}${src.includes("?") ? "&" : "?"}autoplay=1`;
  return (
    <Figure {...figure}>
      <div className="oi-video-embed" style={{ aspectRatio: ratio }}>
        {on ? (
          <iframe
            // The button that had the focus is gone: the player takes it.
            ref={(el) => el?.focus()}
            src={url}
            title={title}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button type="button" className="oi-video-play oi-focus" aria-label={`Play: ${title}`} onClick={() => setOn(true)}>
            <img src={poster} alt="" />
            <span className="oi-video-glyph">
              <Play />
            </span>
          </button>
        )}
      </div>
    </Figure>
  );
}
