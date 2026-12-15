import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Body, Container, focusRing, H1, H2, H3 } from "@/components/site/ui";
import { cn } from "@/lib/utils";

/** The homepage's own headings; `muted` is the second half of the sentence. */
export function Title({
  as: Tag = "h2",
  children,
  muted,
  className,
}: {
  as?: "h1" | "h2";
  children: React.ReactNode;
  muted?: React.ReactNode;
  className?: string;
}) {
  const Heading = Tag === "h1" ? H1 : H2;
  return (
    <Heading className={className}>
      {children}
      {muted ? <> {muted}</> : null}
    </Heading>
  );
}

export function Lead({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-[16px] leading-[26px] tracking-[-0.01em] text-pretty text-ink-muted", className)} {...props} />;
}

/** A section opener, centred or with its sentence on the right. */
export function Heading({ title, muted, lead, center }: { title: React.ReactNode; muted?: React.ReactNode; lead?: React.ReactNode; center?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-5", center ? "items-center text-center" : "md:flex-row md:items-end md:justify-between md:gap-16")}>
      <Title muted={muted} className={center ? "max-w-[720px]" : undefined}>
        {title}
      </Title>
      {lead ? <Lead className={center ? "max-w-[560px]" : "max-w-[430px] md:pb-1"}>{lead}</Lead> : null}
    </div>
  );
}

export function Section({ id, className, children }: { id?: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={cn("scroll-mt-20 pt-[110px] md:pt-[140px]", className)}>
      <Container>{children}</Container>
    </section>
  );
}

/** The stage every picture sits on, the same as the homepage's tiles. */
export function Glow({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("stage grid grid-cols-[minmax(0,1fr)] place-items-center rounded-[24px] p-5 sm:p-10", className)}>{children}</div>;
}

/** A panel on the stage: what it shows, the figure, then the picture that explains it. */
export function Figure({
  label,
  value,
  unit,
  chip,
  className,
  children,
}: {
  label: React.ReactNode;
  value: string;
  unit: string;
  chip?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("relative w-full max-w-[460px] rounded-[14px] bg-panel p-5 shadow-(--ill-shadow) sm:p-6", className)}>
      {chip ? (
        <span className="absolute top-5 right-5 rounded-md bg-chip px-2 py-1.5 font-mono text-[11px] leading-none text-ink-11 shadow-[inset_0_0_0_0.5px_var(--line)] sm:top-6 sm:right-6">
          {chip}
        </span>
      ) : null}
      <p className="truncate pr-24 font-mono text-[12px] leading-4 text-ink-10">{label}</p>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-[13px] leading-5 text-ink-10">
        <span className="text-[26px] leading-8 font-medium tracking-[-0.035em] text-ink-12 tabular-nums">{value}</span>
        {unit}
      </p>
      <div className="mt-5">{children}</div>
    </div>
  );
}

/** Bars against the largest value, the one that matters in blue. */
export function Bars({ rows }: { rows: { label: string; value: number; text: string; best?: boolean }[] }) {
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[72px_1fr_60px] items-center gap-3 text-[13px] leading-5">
          <span className={r.best ? "text-ink-12" : "text-ink-11"}>{r.label}</span>
          <span className="h-1.5 overflow-hidden rounded-full bg-ink-12/[0.06]">
            <span className={cn("block h-full rounded-full", r.best ? "bg-brand-500" : "bg-ink-12/30")} style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className={cn("text-right tabular-nums", r.best ? "text-ink-12" : "text-ink-11")}>{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function Arrow({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn("eyebrow-link rounded-[3px]", focusRing)}>
      {children}
      <ArrowRight aria-hidden className="size-3.5" />
    </Link>
  );
}

/** Numbered steps, the "how to" every feature page carries. */
export function Steps({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((s, i) => (
        <li key={s.title} className="border-t border-hair pt-5">
          <span className="font-mono text-[12px] leading-4 text-ink-9">{String(i + 1).padStart(2, "0")}</span>
          <H3 className="mt-2">{s.title}</H3>
          <Body className="mt-2">{s.body}</Body>
        </li>
      ))}
    </ol>
  );
}
