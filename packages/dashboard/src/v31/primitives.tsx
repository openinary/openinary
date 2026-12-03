"use client";

/**
 * The prototype's small parts (btn, seg, chip, badge, meter, more, sec, avatar),
 * as React. They render the prototype's own class names, styled by v31.css.
 */
import { forwardRef } from "react";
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
  return (
    <div className={cx("seg", className)} role="radiogroup" aria-label={label}>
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

const AV_COLORS = [
  "linear-gradient(135deg,#f59e6b,#e8590c)",
  "linear-gradient(135deg,#7aa2ff,#2257c7)",
  "linear-gradient(135deg,#86d6a5,#16a34a)",
  "linear-gradient(135deg,#c4a6ff,#7c3aed)",
  "linear-gradient(135deg,#7dd3d8,#0e7490)",
];
export function initialsOf(name: string) {
  // First code point of each word (emoji stay whole), capped at two letters (ß uppercases to SS).
  const first = (w?: string) => (w ? Array.from(w)[0] : "");
  const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
  return Array.from((first(parts[0]) || "?").toLocaleUpperCase() + first(parts[1]).toLocaleUpperCase())
    .slice(0, 2)
    .join("");
}
function hueOf(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AV_COLORS[h % AV_COLORS.length];
}

export function Avatar({ name, image, size = 28 }: { name: string; image?: string | null; size?: number }) {
  return (
    <span
      className="av"
      style={{
        background: image ? undefined : hueOf(name),
        width: size,
        height: size,
        fontSize: Math.round(size / 2.6),
        overflow: "hidden",
      }}
    >
      {image ? (
        <img src={image} alt="" width={size} height={size} referrerPolicy="no-referrer" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

/** The workspace's square mark: its logo, or its initial on a dark tile. */
export function WsLogo({ name, logo, size }: { name: string; logo?: string | null; size?: number }) {
  const style = size ? { width: size, height: size, fontSize: Math.round(size * 0.62) } : undefined;
  return logo ? (
    <img className="wslogo" src={logo} alt="" width={size ?? 16} height={size ?? 16} style={{ ...style, objectFit: "cover" }} />
  ) : (
    <span className="wslogo" style={{ background: "var(--ink)", color: "var(--bg)", ...style }}>
      {name.trim()[0]?.toUpperCase() ?? "?"}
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
