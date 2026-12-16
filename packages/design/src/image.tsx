"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useState } from "react";
import { Button } from "./button";
import { Figure } from "./frame";

export interface ImageProps extends Omit<React.ComponentProps<"img">, "className" | "children" | "src"> {
  /** The file. */
  src: string;
  /** What the picture shows. An empty string for a picture that only decorates. */
  alt: string;
  /** The same picture for the dark theme. */
  srcDark?: string;
  /** In pixels, with `height`: the page keeps the room before the file loads. */
  width?: number | `${number}`;
  /** In pixels, with `width`. */
  height?: number | `${number}`;
  /** A sunken box around the picture. */
  frame?: boolean;
  /** Under the picture. */
  caption?: React.ReactNode;
  /** A click shows it as large as the window. Pass the URL of a bigger file to load that one then. */
  zoom?: boolean | string;
  /** Width, margin and position only. */
  className?: string;
}

/** A picture in a text: a screenshot, a diagram, the result of a transformation. */
export function Image({ src, srcDark, alt, frame, caption, zoom, className, ...img }: ImageProps) {
  const [open, setOpen] = useState(false);
  // Both are in the page and the theme hides one: `lazy` keeps it from loading.
  const picture = (light: string, dark: string | undefined, props: React.ComponentProps<"img">) => (
    <>
      <img {...props} src={light} alt={alt} data-only={dark ? "light" : undefined} />
      {dark && <img {...props} src={dark} alt={alt} data-only="dark" />}
    </>
  );
  const page = picture(src, srcDark, { loading: srcDark ? "lazy" : undefined, ...img });
  return (
    <Figure frame={frame} caption={caption} className={className}>
      {zoom ? (
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger className="oi-image-zoom oi-focus" aria-label={alt ? `Enlarge: ${alt}` : "Enlarge the image"}>
            {page}
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className="oi-backdrop oi-image-backdrop" />
            <Dialog.Popup className="oi-image-viewer oi-root" aria-label={alt || "Image"} onClick={() => setOpen(false)}>
              {typeof zoom === "string" ? picture(zoom, undefined, {}) : picture(src, srcDark, {})}
              <Dialog.Close render={<Button icon={<X />} aria-label="Close" />} />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      ) : (
        page
      )}
    </Figure>
  );
}
