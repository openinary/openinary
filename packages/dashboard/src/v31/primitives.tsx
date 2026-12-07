"use client";

/**
 * The prototype's small parts (btn, seg, chip, badge, meter, more, sec, avatar),
 * as React. They render the prototype's own class names, styled by v31.css.
 */
import { forwardRef, useLayoutEffect, useRef, useState } from "react";
import { SkeletonBox } from "skullet/react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** A Lucide icon drawn through a CSS mask (icons.css): follows currentColor. */
export function I({ n, s, className }: { n: string; s?: "s" | "xs" | "l"; className?: string }) {
  return <i aria-hidden className={cx("i", `i-${n}`, s, className)} />;
}

export interface BtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** pri, sm, ghost, ic, danger … the prototype's modifiers. */
  v?: string;
  icon?: string;
  /** A down chevron after the label: the button opens a menu. */
  caret?: boolean;
  loading?: boolean;
}

export const Btn = forwardRef<HTMLButtonElement, BtnProps>(function Btn(
  { v, icon, caret, loading, children, className, type = "button", disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx("btn", v, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spin" aria-hidden /> : icon ? <I n={icon} /> : null}
      {children}
      {caret && <I n="down" className="cv" />}
    </button>
  );
});

/**
 * Tabs that behave like HeroUI's: one indicator (a .seg-ind child) slides from the old choice to
 * the new one, and the arrow keys move the choice, with only the chosen button in the tab order.
 * Until the indicator is placed, the .on button keeps its own look.
 */
export function useSlide<E extends HTMLElement>(keys = true) {
  // A callback ref: the group can mount after the component (a modal's content).
  const [box, setBox] = useState<E | null>(null);
  const place = (animate: boolean) => {
    const ind = box?.querySelector<HTMLElement>(":scope > .seg-ind");
    if (!box || !ind) return;
    const on = box.querySelector<HTMLElement>(":scope > button.on");
    // Where it is now, mid-slide included: a new choice picks up from there.
    const cur = getComputedStyle(ind);
    const from = { translate: cur.translate, width: cur.width, height: cur.height };
    const shown = ind.style.opacity !== "0" && "slide" in box.dataset;
    ind.style.opacity = on ? "" : "0";
    box.dataset.slide = "";
    if (keys) for (const b of box.querySelectorAll<HTMLButtonElement>(":scope > button")) b.tabIndex = !on || b === on ? 0 : -1;
    if (!on) return;
    // Sub-pixel boxes, undone from any scale on the way in (a modal opening).
    const br = box.getBoundingClientRect();
    const r = on.getBoundingClientRect();
    const q = br.width / box.offsetWidth;
    const k = q && Math.abs(q - 1) > 0.02 ? q : 1; // offsetWidth rounds: only a real scale counts
    const cs = getComputedStyle(box); // clientLeft rounds a hairline border
    const x = (r.left - br.left) / k - parseFloat(cs.borderLeftWidth) + box.scrollLeft;
    const y = (r.top - br.top) / k - parseFloat(cs.borderTopWidth);
    // A pill takes the button's box; an underline (.tabs) only its span.
    const pill = !box.classList.contains("tabs");
    const to = { translate: pill ? `${x}px ${y}px` : `${x}px`, width: `${r.width / k}px`, height: pill ? `${r.height / k}px` : from.height };
    for (const a of ind.getAnimations()) a.cancel();
    Object.assign(ind.style, pill ? to : { translate: to.translate, width: to.width });
    // Web Animations, not a CSS transition: next-themes turns transitions off while the theme changes (the Theme tabs).
    const moved = from.translate !== getComputedStyle(ind).translate || from.width !== to.width;
    if (animate && shown && moved && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      ind.animate([from, to], { duration: 250, easing: "cubic-bezier(.32,.72,0,1)" });
  };
  const placed = useRef<E | null>(null);
  // After every render: a new choice slides there, anything else stays put; a new group starts in place.
  useLayoutEffect(() => {
    place(placed.current === box);
    placed.current = box;
  });
  useLayoutEffect(() => {
    if (!box) return;
    // Labels that reflow (a font, a wider box) move it without a slide.
    let size = "";
    const ro = new ResizeObserver(() => {
      const s = `${box.offsetWidth}x${box.offsetHeight}`;
      if (size && s !== size) place(false);
      size = s;
    });
    ro.observe(box);
    const onKey = (e: KeyboardEvent) => {
      const list = [...box.querySelectorAll<HTMLButtonElement>(":scope > button")].filter((b) => !b.disabled);
      const i = list.indexOf(document.activeElement as HTMLButtonElement);
      const n = ({ ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 } as Record<string, number>)[e.key];
      if (i < 0 || n === undefined) return;
      e.preventDefault();
      const b = list[(n + list.length) % list.length];
      b.focus();
      b.click();
    };
    if (keys) box.addEventListener("keydown", onKey);
    return () => {
      ro.disconnect();
      box.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box, keys]);
  return setBox;
}

/**
 * A copy icon that turns into a check in place, after shadcn's copy button: both are stacked and
 * cross-fade with a scale, so the button never changes size (its label stays "Copy"). A polite
 * status says Copied to screen readers.
 */
export function CopyIcon({ done, s }: { done: boolean; s?: "s" | "xs" }) {
  return (
    <>
      <span className={cx("cpi", done && "done")} aria-hidden>
        <I n="copy" s={s} />
        <I n="check" s={s} />
      </span>
      <span className="sr-only" role="status">
        {done ? "Copied" : ""}
      </span>
    </>
  );
}

export function Seg<T extends string>({
  options,
  value,
  onChange,
  className,
  label,
}: {
  options: readonly (T | readonly [T, React.ReactNode])[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  label?: string;
}) {
  const ref = useSlide<HTMLDivElement>();
  return (
    <div ref={ref} className={cx("seg", className)} role="radiogroup" aria-label={label}>
      <span className="seg-ind" aria-hidden />
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o as T, o as T];
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={v === value}
            className={v === value ? "on" : undefined}
            onClick={() => onChange(v)}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}

export const Chip = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { k?: React.ReactNode; icon?: string; nocv?: boolean }
>(function Chip({ k, icon, nocv, children, className, type = "button", ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={cx("chip", className)} {...rest}>
      {icon && <I n={icon} />}
      {k != null && <span className="k">{k}</span>}
      {children}
      {!nocv && <I n="down" />}
    </button>
  );
});

export function Badge({
  children,
  sq,
  si = "check",
  dot,
  icon,
  className,
}: {
  children: React.ReactNode;
  /** A coloured square with an icon (file types, statuses). */
  sq?: string;
  si?: string;
  dot?: string;
  icon?: string;
  className?: string;
}) {
  return (
    <span className={cx("badge", className)}>
      {sq ? (
        <span className="sq" style={{ background: sq }}>
          <I n={si} />
        </span>
      ) : dot ? (
        <span className="dt" style={{ background: dot }} />
      ) : icon ? (
        <I n={icon} s="xs" />
      ) : null}
      {children}
    </span>
  );
}

export const FILE_TYPES = {
  Image: { c: "#2f5bea", i: "image" },
  Video: { c: "#7c3aed", i: "film" },
  File: { c: "#8b8b85", i: "file" },
  Folder: { c: "#d9a21b", i: "folder" },
} as const;
export type FileType = keyof typeof FILE_TYPES;

export function TypeBadge({ type }: { type: FileType }) {
  const t = FILE_TYPES[type];
  return (
    <Badge sq={t.c} si={t.i}>
      {type}
    </Badge>
  );
}

/** blue, amber, green, red, grey … */
export function Tag({ children, c, className }: { children: React.ReactNode; c?: string; className?: string }) {
  return <span className={cx("tag", c, className)}>{children}</span>;
}

/** p in percent. Amber from 90 %. */
export function Meter({ p, color, className }: { p: number; color?: string; className?: string }) {
  const w = Math.max(0, Math.min(100, p));
  return (
    <div className={cx("meter", className)} role="meter" aria-valuenow={Math.round(w)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${w}%`, background: color ?? (w >= 90 ? "var(--amber)" : "var(--green)") }} />
    </div>
  );
}

export const More = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement>>(
  function More({ className, ...rest }, ref) {
    return (
      <button ref={ref} type="button" aria-label="More" className={cx("more", className)} {...rest}>
        <I n="more" />
      </button>
    );
  },
);

/** A section title, an optional count or period in ink3, actions on the right. */
export function Sec({ title, meta, acts }: { title: React.ReactNode; meta?: React.ReactNode; acts?: React.ReactNode }) {
  return (
    <div className="sec">
      <h2>
        {title}
        {meta != null && <span className="meta">{meta}</span>}
      </h2>
      {acts && <div className="acts">{acts}</div>}
    </div>
  );
}

/** A workspace's name until someone names it: "Ada's Workspace", from the owner's first name. */
export function defaultWorkspaceName(userName?: string | null) {
  const first = userName?.trim().split(/\s+/)[0];
  return first ? `${first}'s Workspace` : "Workspace";
}

/** Clerk-style default for a person with no photo: the brand gradient and a white silhouette. */
const SILHOUETTE = (
  <svg viewBox="0 0 128 128" width="100%" height="100%" aria-hidden>
    <circle cx="64" cy="54" r="21" fill="#fff" />
    <path d="M22 128v-8a32 32 0 0 1 32-32h20a32 32 0 0 1 32 32v8z" fill="#fff" />
  </svg>
);

export function Avatar({ image, size = 28 }: { name: string; image?: string | null; size?: number }) {
  return (
    <span className={image ? "av" : "av av-def"} style={{ width: size, height: size, overflow: "hidden" }}>
      {image ? (
        <img src={image} alt="" width={size} height={size} referrerPolicy="no-referrer" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        SILHOUETTE
      )}
    </span>
  );
}

/** Clerk-style default for a workspace with no logo: the same gradient and a white building. */
export const BUILDING = (
  <svg viewBox="0 0 128 128" width="100%" height="100%" aria-hidden>
    <path
      fill="#fff"
      fillRule="evenodd"
      d="M44 30h40a6 6 0 0 1 6 6v56a6 6 0 0 0 6 6H32a6 6 0 0 0 6-6V36a6 6 0 0 1 6-6zM56 98v-8a8 8 0 0 1 16 0v8zM50 44h9v9h-9zM69 44h9v9h-9zM50 60h9v9h-9zM69 60h9v9h-9z"
    />
  </svg>
);

/** The workspace's square mark: its logo, or the default building. */
export function WsLogo({ logo, size }: { name: string; logo?: string | null; size?: number }) {
  const style = size ? { width: size, height: size } : undefined;
  return logo ? (
    <img className="wslogo" src={logo} alt="" width={size ?? 16} height={size ?? 16} style={{ ...style, objectFit: "cover" }} />
  ) : (
    <span className="wslogo av-def" style={style}>
      {BUILDING}
    </span>
  );
}

export function Spin({ dark }: { dark?: boolean }) {
  return (
    <span
      className="spin"
      aria-hidden
      style={dark ? { borderColor: "var(--line3)", borderTopColor: "var(--ink2)" } : undefined}
    />
  );
}

export { cx };

/** A loading placeholder bar for small spots outside a measured <Skeleton>: skullet's box, so it shimmers in step. */
export function Sk({ w, h = 10, r = 4 }: { w: number | string; h?: number; r?: number }) {
  // In a box one line tall, so the text that replaces it takes the same height.
  return (
    <span className="v31-skl" style={typeof w === "string" && w.endsWith("%") ? { width: w } : undefined}>
      <SkeletonBox className="v31-sk" width={typeof w === "string" && w.endsWith("%") ? "100%" : w} height={h} radius={r} />
    </span>
  );
}

/** A file name cut in the middle when it overflows, so its end and extension stay readable: "Q4-board…v5-legal.pdf". */
export function FileName({ name, title = name }: { name: string; title?: string }) {
  const chars = Array.from(name);
  if (chars.length <= 16) return <span className="trunc" title={title}>{name}</span>;
  return (
    <span className="midtrunc" title={title}>
      <span>{chars.slice(0, -12).join("")}</span>
      <span>{chars.slice(-12).join("")}</span>
    </span>
  );
}
