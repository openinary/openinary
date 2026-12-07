"use client";

/**
 * A dashboard preview image. Previews are made in the browser after upload,
 * so a 404 means "not yet": it retries for about a minute (as @openinary/ui's
 * VideoThumbnail does), showing the file-type icon meanwhile and after.
 */
import { encodePath, useHideThumbnails } from "@openinary/ui";
import { useEffect, useRef, useState } from "react";

import { cx, I, Sk } from "../primitives";

const RETRY = [1000, 2000, 4000, 8000, 15000, 30000];

// Previews are keyed by path, so a rename or a move makes the server render
// every preview under it again. Until the new one loads, the old URL (still in
// the browser's cache: previews are cached for a year) stands in for it.
// ponytail: client-side stand-in only; keying derivatives on a stable id (#184) would spare the re-render.
const moved: { from: string; to: string }[] = [];

/** Call once a file or folder at `from` now lives at `to`. */
export function carryThumbs(from: string, to: string) {
  if (from === to) return;
  moved.unshift({ from: `/${encodePath(from)}`, to: `/${encodePath(to)}` });
  moved.length = Math.min(moved.length, 100);
}

function previousOf(src: string) {
  for (const { from, to } of moved) {
    if (src.endsWith(to)) return src.slice(0, -to.length) + from;
    const i = src.indexOf(`${to}/`);
    if (i !== -1) return src.slice(0, i) + from + src.slice(i + to.length);
  }
  return null;
}

export function Thumb({
  src,
  type,
  className,
  big,
}: {
  /** Empty while the delivery base is unknown. */
  src: string;
  type: "image" | "video" | "file";
  className?: string;
  /** The detail's preview: contained, not cropped. */
  big?: boolean;
}) {
  const [state, setState] = useState<"load" | "ok" | "fail">("load");
  const [n, setN] = useState(0);
  const [prev, setPrev] = useState<string | null>(() => (src ? previousOf(src) : null));
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Reset while rendering, and only when src changes: an effect ran after the
  // first paint, by which time a cached image (the grid's, in the details) had
  // already fired onLoad, and put it back to "load" for good.
  const [shown, setShown] = useState(src);
  if (shown !== src) {
    setShown(src);
    setState("load");
    setN(0);
    setPrev(src ? previousOf(src) : null);
  }
  useEffect(() => () => clearTimeout(timer.current), [src]);

  const [hidden] = useHideThumbnails();

  const icon = type === "video" ? "film" : type === "image" ? "image" : "file";
  // Settings > Appearance > Hide thumbnails: the type icon, nothing fetched. The detail's preview still shows.
  if (hidden && !big)
    return (
      <span className="as-ph" aria-hidden>
        <I n={icon} s="s" />
      </span>
    );
  return (
    <>
      {state !== "ok" && prev && (
        <img
          src={prev}
          alt=""
          decoding="async"
          draggable={big ? undefined : false}
          className={cx("as-img in", big && "big", className)}
          onError={() => setPrev(null)}
        />
      )}
      {state !== "ok" && !prev && (
        <span className={cx("as-ph", big && "big")} aria-hidden>
          {big ? <Sk w="100%" h={200} r={6} /> : <I n={icon} s="s" />}
        </span>
      )}
      {src && state !== "fail" && (
        <img
          // A fresh element per attempt: the browser asks again.
          key={n}
          src={src}
          alt=""
          loading={big ? "eager" : "lazy"}
          decoding="async"
          // Small thumbnails sit in draggable rows and tiles: the row is what moves, not the picture.
          draggable={big ? undefined : false}
          className={cx("as-img", big && "big", state === "ok" && "in", className)}
          // A cached picture (the grid's, opened in the details) can finish
          // loading before React counts the element as mounted, and React
          // drops that load event: the preview then waited forever.
          ref={(el) => {
            if (el?.complete && el.naturalWidth) setState("ok");
          }}
          onLoad={() => setState("ok")}
          onError={() => {
            const d = RETRY[n];
            if (d === undefined) return setState("fail");
            timer.current = setTimeout(() => setN((k) => k + 1), d);
          }}
        />
      )}
    </>
  );
}
