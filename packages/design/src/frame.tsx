import { cx } from "./cx";

/** @internal The figure of a Frame, an Image and a Video. */
export function Figure({
  frame,
  padded,
  caption,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"figure">, "className"> & { frame?: boolean; padded?: boolean; caption?: React.ReactNode; className?: string }) {
  return (
    <figure {...props} className={cx("oi-figure oi-root", className)} data-frame={frame ? "" : undefined}>
      <div className="oi-figure-content" data-padded={padded ? "" : undefined}>
        {children}
      </div>
      {caption && <figcaption className="oi-figure-caption">{caption}</figcaption>}
    </figure>
  );
}

export interface FrameProps extends Omit<React.ComponentProps<"figure">, "className"> {
  /** Under the content, inside the frame: what to look at. One or two sentences. */
  caption?: React.ReactNode;
  /** Room around the content, for anything that is not a picture: a form, a chart, a few buttons. */
  padded?: boolean;
  /** An `<img>`, a `<picture>` or a `<video>` that fills the frame. Anything else with `padded`. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** A sunken box around a screenshot or a live example, with an optional caption. */
export function Frame(props: FrameProps) {
  return <Figure {...props} frame />;
}
