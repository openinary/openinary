"use client";

/**
 * A dashboard preview image. Previews are made in the browser after upload,
 * so a 404 means "not yet": it retries for about a minute (as @openinary/ui's
 * VideoThumbnail does), showing the file-type icon meanwhile and after.
 */
import { useEffect, useRef, useState } from "react";

import { cx, I } from "../primitives";

const RETRY = [1000, 2000, 4000, 8000, 15000, 30000];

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
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    setState("load");
    setN(0);
    return () => clearTimeout(timer.current);
  }, [src]);

  const icon = type === "video" ? "film" : type === "image" ? "image" : "file";
  return (
    <>
      {state !== "ok" && (
        <span className={cx("as-ph", big && "big")} aria-hidden>
          <I n={icon} s={big ? "l" : "s"} />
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
