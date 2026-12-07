"use client";

/**
 * The prototype's sheets: a bottom sheet on mobile (grab handle, scrolls
 * inside, swipe down to dismiss), a drawer from the left, a floating panel
 * from the right on tablet. Same markup and classes as sheet() and
 * bindSheets() in the prototype (responsive.css).
 */
import { createContext, useCallback, useContext, useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export type SheetDir = "down" | "left" | "right";

const HANDLE = ".grab, .modal .mh, .dh, .pst, .ldh";
const EASE = "cubic-bezier(.32,.72,0,1)";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
/** Open sheets, last on top: Escape and the focus trap belong to the topmost. */
const STACK: (HTMLDivElement | null)[] = [];

const SheetCloseContext = createContext<(() => void) | null>(null);
/** Close the sheet this sits in with its exit animation (or null outside one). */
export const useSheetClose = () => useContext(SheetCloseContext);

export function Drawer({
  dir = "down",
  cls,
  z,
  onClose,
  label,
  children,
}: {
  dir?: SheetDir;
  cls?: string;
  z?: number;
  onClose: () => void;
  label?: string;
  children: React.ReactNode;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const ovRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const close = useCallback(() => {
    const sh = sheetRef.current;
    if (closing.current) return;
    closing.current = true;
    if (!sh || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onCloseRef.current();
      return;
    }
    sh.style.transition = `transform .26s ${EASE}`;
    sh.style.transform =
      dir === "down"
        ? "translateY(calc(100% + 24px))"
        : dir === "left"
          ? "translateX(calc(-100% - 24px))"
          : "translateX(calc(100% + 24px))";
    const ov = ovRef.current;
    if (ov) {
      ov.classList.remove("drag");
      ov.style.setProperty("--p", "0");
    }
    setTimeout(() => onCloseRef.current(), 240);
  }, [dir]);

  // Escape closes the topmost sheet only; focus stays inside and goes back
  // where it was on close; the page behind neither scrolls nor takes focus.
  useEffect(() => {
    const sh = sheetRef.current;
    const back = document.activeElement as HTMLElement | null;
    STACK.push(sh);
    const key = (e: KeyboardEvent) => {
      if (STACK[STACK.length - 1] !== sh) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
      if (e.key === "Tab" && sh) {
        const f = [...sh.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === sh)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    const app = document.querySelector<HTMLElement>(".app");
    const wasInert = app?.inert;
    if (app) app.inert = true;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sh?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", key);
      STACK.splice(STACK.indexOf(sh), 1);
      if (app && !STACK.length) app.inert = !!wasInert;
      if (!STACK.length) document.body.style.overflow = prev;
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, [close]);

  // Swipe to dismiss (bindSheets): the handle or header with a mouse, or a
  // finger anywhere once the content is scrolled to the top.
  useEffect(() => {
    const sh = sheetRef.current;
    const ov = ovRef.current;
    if (!sh) return;
    let x0 = 0;
    let y0 = 0;
    let d = 0;
    let lastD = 0;
    let lastT = 0;
    let v = 0;
    let mode: null | "drag" | "wait" | "tdrag" = null;
    const dist = (x: number, y: number) => (dir === "down" ? y - y0 : dir === "left" ? x0 - x : x - x0);
    const size = () => (dir === "down" ? sh.offsetHeight : sh.offsetWidth);
    const apply = () => {
      const shown = d < 0 ? -Math.min(18, Math.sqrt(-d) * 2) : d;
      sh.style.transform =
        dir === "down" ? `translateY(${shown}px)` : `translateX(${dir === "left" ? -shown : shown}px)`;
      ov?.style.setProperty("--p", String(Math.max(0, Math.min(1, 1 - shown / size()))));
    };
    const begin = (x: number, y: number) => {
      x0 = x;
      y0 = y;
      d = 0;
      lastD = 0;
      lastT = performance.now();
      v = 0;
      sh.style.transition = "none";
      ov?.classList.add("drag");
    };
    const step = (x: number, y: number) => {
      d = dist(x, y);
      const t = performance.now();
      if (t - lastT > 0) v = (d - lastD) / (t - lastT);
      lastD = d;
      lastT = t;
      apply();
    };
    const finish = () => {
      ov?.classList.remove("drag");
      if (d > Math.min(160, size() * 0.3) || (v > 0.45 && d > 16)) return close();
      sh.style.transition = `transform .3s ${EASE}`;
      sh.style.transform = "";
      ov?.style.setProperty("--p", "1");
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      const t = e.target as HTMLElement;
      if (dir === "down" && !t.closest(HANDLE)) return;
      if (t.closest("button, input, a, .seg, textarea, select") && !t.closest(".grab")) return;
      begin(e.clientX, e.clientY);
      mode = "drag";
      sh.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (mode === "drag" && e.pointerType !== "touch") step(e.clientX, e.clientY);
    };
    const up = (e: PointerEvent) => {
      if (mode === "drag" && e.pointerType !== "touch") {
        mode = null;
        finish();
      }
    };
    let sc: HTMLElement | null = null;
    let fromHandle = false;
    const tstart = (e: TouchEvent) => {
      const t = e.touches[0];
      x0 = t.clientX;
      y0 = t.clientY;
      mode = "wait";
      const target = e.target as HTMLElement;
      fromHandle = !!target.closest(HANDLE);
      sc = target.closest(".mb, .sbody, .pmenu, .side, .detail");
    };
    const tmove = (e: TouchEvent) => {
      if (!mode) return;
      const t = e.touches[0];
      const dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (mode === "wait") {
        if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
        if (dir === "down")
          mode =
            (dy > 0 && Math.abs(dy) > Math.abs(dx) && (fromHandle || !sc || sc.scrollTop <= 0)) ||
            (fromHandle && Math.abs(dy) > Math.abs(dx))
              ? "tdrag"
              : null;
        else mode = Math.abs(dx) > Math.abs(dy) ? "tdrag" : null;
        if (mode === "tdrag") begin(x0, y0);
      }
      if (mode === "tdrag") {
        e.preventDefault();
        step(t.clientX, t.clientY);
      }
    };
    const tend = () => {
      if (mode === "tdrag") finish();
      mode = null;
    };
    sh.addEventListener("pointerdown", down);
    sh.addEventListener("pointermove", move);
    sh.addEventListener("pointerup", up);
    sh.addEventListener("pointercancel", up);
    sh.addEventListener("touchstart", tstart, { passive: true });
    sh.addEventListener("touchmove", tmove, { passive: false });
    sh.addEventListener("touchend", tend);
    sh.addEventListener("touchcancel", tend);
    return () => {
      sh.removeEventListener("pointerdown", down);
      sh.removeEventListener("pointermove", move);
      sh.removeEventListener("pointerup", up);
      sh.removeEventListener("pointercancel", up);
      sh.removeEventListener("touchstart", tstart);
      sh.removeEventListener("touchmove", tmove);
      sh.removeEventListener("touchend", tend);
      sh.removeEventListener("touchcancel", tend);
    };
  }, [dir, close]);

  return createPortal(
    <SheetCloseContext.Provider value={close}>
      <div
        ref={ovRef}
        className={`sov sov-${dir} in`}
        style={z ? { zIndex: z } : undefined}
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          className={`sheet sh-${dir} in ${cls ?? ""}`}
          style={{ outline: "none" }}
        >
          {dir === "down" && (
            <div className="grab">
              <i />
            </div>
          )}
          {children}
        </div>
      </div>
    </SheetCloseContext.Provider>,
    document.body,
  );
}
