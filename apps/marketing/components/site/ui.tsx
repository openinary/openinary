import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

import { APP_URL, DOCS_URL } from "@openinary/site";

import { cn } from "@/lib/utils";

/**
 * The site's primitives: a 1200px column (.shell), 36px buttons (.btn),
 * medium display type and 28px tiles on #202020. Classes live in
 * styles/index.css.
 */

import { StartLabel } from "@/components/site/signed-in";

export const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-page";

export function Container({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("shell", className)}
      {...props}
    />
  );
}

/**
 * Buttons: `primary` (white) is the one action a block asks for, Start for
 * free above all; `secondary` (dark) is everything else. Two sizes: the
 * default 36px, and `btn-sm` (32px) in the header.
 */
const buttonVariants = {
  primary: "btn btn-primary",
  secondary: "btn btn-secondary",
  ghost: `inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink-11 transition-colors hover:text-ink-12 ${focusRing}`,
} as const;

export type ButtonVariant = keyof typeof buttonVariants;

/** Every text field and select on the site: the Enterprise form, the calculator. */
export const fieldClass = "field w-full";

export function buttonClass(variant: ButtonVariant = "primary", className?: string) {
  return cn(buttonVariants[variant], className);
}

/** Links that leave the site open in a new tab, everything else stays. */
function external(href: string) {
  return /^https?:/.test(href)
    ? { target: "_blank", rel: "noopener noreferrer" }
    : {};
}

export function ButtonLink({
  href,
  variant = "primary",
  className,
  ...props
}: Omit<React.ComponentProps<typeof Link>, "href"> & {
  href: string;
  variant?: ButtonVariant;
}) {
  return (
    <Link
      href={href}
      {...external(href)}
      className={buttonClass(variant, className)}
      {...props}
    />
  );
}

/** The pair every hero and closing block ends on. */
export function StartButtons({
  location,
  secondary = { href: DOCS_URL, label: "Read the docs" },
  secondaryClassName,
  className,
}: {
  location: string;
  secondary?: { href: string; label: string; event?: string };
  /** E.g. "max-sm:hidden" where the hero has to stay light on a phone. */
  secondaryClassName?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <ButtonLink
        href={APP_URL}
        data-track-event="cloud_cta_clicked"
        data-track-prop-location={location}
      >
        <StartLabel />
      </ButtonLink>
      <ButtonLink
        href={secondary.href}
        variant="secondary"
        className={secondaryClassName}
        data-track-event={secondary.event ?? "docs_clicked"}
        data-track-prop-location={location}
      >
        {secondary.label}
      </ButtonLink>
    </div>
  );
}

/** "Label ->": the quiet way out of a block. A trailing arrow in children is dropped for the icon. */
export function TextLink({
  href,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Link>, "href"> & { href: string }) {
  const label = typeof children === "string" ? children.replace(/\s*[↗→]$/, "") : children;
  return (
    <Link href={href} {...external(href)} className={cn("eyebrow-link rounded-[3px]", focusRing, className)} {...props}>
      {label}
      <ArrowRight aria-hidden className="size-3.5" />
    </Link>
  );
}

export function H1({ className, ...props }: React.ComponentProps<"h1">) {
  return (
    <h1
      className={cn(
        "text-balance text-[40px] font-medium leading-[44px] tracking-[-0.035em] text-ink-12 sm:text-[52px] sm:leading-[56px] lg:text-[64px] lg:leading-[68px]",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Section heading. `muted` is a second sentence in the same line, the
 * reference's two-tone headings ("From a repo to a live site. Then it keeps
 * itself running.").
 */
export function H2({
  className,
  muted,
  children,
  ...props
}: React.ComponentProps<"h2"> & { muted?: React.ReactNode }) {
  return (
    <h2
      className={cn(
        "max-w-[620px] text-balance text-[32px] font-medium leading-[36px] tracking-[-0.03em] text-ink-12 md:text-[40px] md:leading-[44px]",
        className,
      )}
      {...props}
    >
      {children}
      {muted ? <> {muted}</> : null}
    </h2>
  );
}

export function H3({
  className,
  muted,
  children,
  ...props
}: React.ComponentProps<"h3"> & { muted?: React.ReactNode }) {
  return (
    <h3
      className={cn(
        "text-[16px] font-medium leading-6 tracking-[-0.015em] text-ink-12",
        className,
      )}
      {...props}
    >
      {children}
      {muted ? <> {muted}</> : null}
    </h3>
  );
}

export function Lede({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "max-w-[460px] text-pretty text-[16px] leading-[26px] tracking-[-0.01em] text-ink-muted",
        className,
      )}
      {...props}
    />
  );
}

export function Body({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p className={cn("text-[14px] leading-[22px] tracking-[-0.005em] text-ink-10", className)} {...props} />
  );
}

/** Small rounded label next to a title: "Free", "Open source", "Feature". */
export function Pill({
  className,
  tone = "neutral",
  ...props
}: React.ComponentProps<"span"> & { tone?: "neutral" | "green" | "amber" | "red" }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium leading-none",
        tone === "neutral" && "bg-chip text-ink-11 shadow-[inset_0_0_0_0.5px_var(--line)]",
        tone === "green" && "bg-ok-bg text-ok shadow-[0_0_0_0.5px_var(--ok-ring)]",
        tone === "amber" && "bg-warn-bg text-warn shadow-[0_0_0_0.5px_var(--warn-ring)]",
        tone === "red" && "bg-bad-bg text-bad shadow-[0_0_0_0.5px_var(--bad-ring)]",
        className,
      )}
      {...props}
    />
  );
}

export function CheckList({
  items,
  className,
}: {
  items: React.ReactNode[];
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-col gap-2.5 text-[14px] leading-5 text-ink-11", className)}>
      {items.map((item, i) => (
        <li key={i} className="flex gap-2">
          <Check className="mt-0.5 size-4 shrink-0 text-brand-strong" aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export type SkyTone = "dawn" | "clear" | "haze" | "dusk" | "ocean";

/** A painted sky, the backdrop every product shot sits on. */
export function Sky({
  tone = "clear",
  className,
  ...props
}: React.ComponentProps<"div"> & { tone?: SkyTone }) {
  return <div className={cn("sky", `sky-${tone}`, className)} {...props} />;
}

/**
 * The glassy window a product shot floats in: a translucent rim around a dark
 * pane, so the sky shows through the edge.
 */
export function Window({
  className,
  innerClassName,
  children,
}: {
  className?: string;
  innerClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "shot-rim",
        className,
      )}
    >
      <div
        className={cn(
          "overflow-hidden rounded-[12px] bg-frame text-ink-12",
          innerClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Feature tile: a square 28px stage holding a cropped product shot, the
 * title and a line under it.
 */
export function ShotTile({
  shot,
  zoom,
  title,
  muted,
  body,
  children,
  shotClassName,
  className,
}: {
  /** Kept for callers; the stage is flat now. */
  tone?: SkyTone;
  /** Scale classes for the illustration, sized to the tile it sits in. */
  zoom?: string;
  shot: React.ReactNode;
  title: string;
  muted?: string;
  body: React.ReactNode;
  children?: React.ReactNode;
  shotClassName?: string;
  className?: string;
}) {
  return (
    <li className={cn("flex min-w-0 flex-col", className)}>
      <div className={cn("stage relative grid aspect-[4/3] place-items-center overflow-hidden rounded-[24px]", shotClassName)}>
        <div className={cn("origin-center", zoom ?? "scale-[1.05] lg:scale-100 xl:scale-[1.1]")}>{shot}</div>
      </div>
      <div className="mt-[18px]">
        <H3>
          {title}
          {muted ? <span className="text-ink-10"> {muted}</span> : null}
        </H3>
        <Body className="mt-1.5">{body}</Body>
        {children}
      </div>
    </li>
  );
}

/** A plain tile: title and a line, optionally a link out. */
export function InfoTile({
  title,
  body,
  href,
  badge,
  className,
}: {
  title: string;
  body: React.ReactNode;
  href?: string;
  badge?: string;
  className?: string;
}) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="flex flex-wrap items-center gap-2 text-[16px] font-medium leading-6 tracking-[-0.015em] text-ink-12">
          {title}
          {badge ? <Pill>{badge}</Pill> : null}
        </span>
        {href ? (
          <span aria-hidden className="text-ink-10 transition-colors group-hover:text-ink-12">
            ↗
          </span>
        ) : null}
      </div>
      <p className="mt-1.5 text-[14px] leading-[22px] tracking-[-0.005em] text-ink-10">{body}</p>
    </>
  );
  const cls = cn(
    "group block rounded-[16px] bg-tile p-5 transition-colors",
    href && "hover:bg-ink-3",
    className,
  );
  return href ? (
    <Link href={href} {...external(href)} className={cn(cls, focusRing)}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
