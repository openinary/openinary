import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

const ON = ':scope > :is([aria-selected="true"], [aria-pressed="true"])';

/**
 * The dashboard's tabs, for a `.seg` here: its `.seg-ind` child slides from
 * the old choice to the new one. Until it is placed, the choice keeps its own
 * look, so the server's markup is already right.
 */
export function useSlide() {
  const box = useRef<HTMLDivElement>(null);
  const place = useCallback((animate: boolean) => {
    const ind = box.current?.querySelector<HTMLElement>(":scope > .seg-ind");
    if (!box.current || !ind) return;
    const on = box.current.querySelector<HTMLElement>(ON);
    // From nowhere, it appears in place rather than sliding in from the last choice.
    ind.style.transitionDuration = animate && ind.style.opacity === "1" ? "" : "0s";
    ind.style.opacity = on ? "1" : "0";
    if (on) Object.assign(ind.style, { translate: `${on.offsetLeft}px`, width: `${on.offsetWidth}px` });
    box.current.dataset.slide = "";
  }, []);
  useLayoutEffect(() => place(true));
  // Labels change width when the font arrives.
  useEffect(() => {
    const ro = new ResizeObserver(() => place(false));
    for (const b of box.current!.children) if (!b.matches(".seg-ind")) ro.observe(b);
    return () => ro.disconnect();
  }, [place]);
  return box;
}
