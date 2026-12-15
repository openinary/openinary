"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Maximize2, Minus, Plus, Scan, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "./button";
import { cx } from "./cx";

const STEP = 1.25;

/** The drawing in its scroller. `width` is null while it fits: the SVG sizes itself. */
function useCanvas() {
  const canvas = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const shown = useRef(0);

  const zoom = (by: number) => {
    const svg = canvas.current?.querySelector("svg");
    if (!svg) return;
    const now = svg.getBoundingClientRect().width;
    const natural = svg.viewBox.baseVal?.width || now;
    shown.current = now;
    setWidth(Math.min(Math.max(now * by, natural / 4), natural * 4));
  };

  // What was in the middle stays in the middle.
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el || width == null || !shown.current) return;
    const by = width / shown.current;
    el.scrollLeft = (el.scrollLeft + el.clientWidth / 2) * by - el.clientWidth / 2;
    el.scrollTop = (el.scrollTop + el.clientHeight / 2) * by - el.clientHeight / 2;
  }, [width]);

  return { canvas, width, zoom, fit: () => setWidth(null) };
}

type CanvasState = ReturnType<typeof useCanvas>;

function Canvas({ state: { canvas, width, zoom, fit }, label, svg }: { state: CanvasState; label: string; svg: string }) {
  // Its size at 100%: it never fits by shrinking under half of it.
  const full = svg.match(/viewBox="\S+ \S+ ([\d.]+)/)?.[1];
  const grab = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      ref={canvas}
      className="oi-mermaid-canvas oi-focus"
      role="group"
      aria-label={label}
      tabIndex={0}
      dir="ltr"
      onKeyDown={(event) => {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === "+" || event.key === "=") zoom(STEP);
        else if (event.key === "-") zoom(1 / STEP);
        else if (event.key === "0") fit();
      }}
      // A mouse has no sideways wheel: it drags. A finger and a trackpad scroll.
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        grab.current = { x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!grab.current) return;
        event.currentTarget.scrollBy(grab.current.x - event.clientX, grab.current.y - event.clientY);
        grab.current = { x: event.clientX, y: event.clientY };
      }}
      onLostPointerCapture={() => {
        grab.current = null;
      }}
    >
      <div
        className="oi-mermaid-drawing"
        data-zoomed={width == null ? undefined : ""}
        style={width == null ? { minWidth: full && Number(full) / 2 } : { width }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}

function Zoom({ state: { zoom, fit } }: { state: CanvasState }) {
  return (
    <>
      <Button variant="ghost" size="small" icon={<Minus />} aria-label="Zoom out" onClick={() => zoom(1 / STEP)} />
      <Button variant="ghost" size="small" icon={<Plus />} aria-label="Zoom in" onClick={() => zoom(STEP)} />
      <Button variant="ghost" size="small" icon={<Scan />} aria-label="Fit" onClick={fit} />
    </>
  );
}

export interface MermaidProps {
  /** The diagram, already drawn by Mermaid. Inserted as is: never pass an SVG you did not make. */
  svg: string;
  /** What the diagram says, in a sentence. A screen reader reads the boxes, not the arrows: say the path. */
  label: string;
  /** Above the diagram. */
  title?: string;
  /** Width, margin and position only. */
  className?: string;
}

/** Shows a Mermaid diagram drawn beforehand, in the colors of the theme, with zoom and full screen. */
export function Mermaid({ svg, label, title, className }: MermaidProps) {
  const card = useCanvas();
  const full = useCanvas();
  // The arrow heads and the styles of Mermaid go by id: the second copy needs its own.
  const id = svg.match(/<svg[^>]*\sid="([^"]+)"/)?.[1];
  return (
    <Dialog.Root onOpenChange={full.fit}>
      <div className={cx("oi-mermaid oi-root", className)}>
        <div className="oi-mermaid-head">
          <span className="oi-mermaid-title oi-truncate">{title}</span>
          <Zoom state={card} />
          <Dialog.Trigger render={<Button variant="ghost" size="small" icon={<Maximize2 />} aria-label="Full screen" />} />
        </div>
        <Canvas state={card} label={label} svg={svg} />
      </div>
      <Dialog.Portal>
        <Dialog.Popup className="oi-mermaid oi-mermaid-full oi-root">
          <div className="oi-mermaid-head">
            <Dialog.Title className="oi-mermaid-title oi-truncate">{title ?? "Diagram"}</Dialog.Title>
            <Zoom state={full} />
            <Dialog.Close render={<Button variant="ghost" size="small" icon={<X />} aria-label="Close" />} />
          </div>
          <Canvas state={full} label={label} svg={id ? svg.replaceAll(id, `${id}-full`) : svg} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
