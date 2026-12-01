import { Window } from "@/components/site/ui";
import { cn } from "@/lib/utils";

/**
 * Product shots, drawn in HTML rather than shipped as screenshots: they stay
 * sharp at any size, cost no bytes, and can't drift from a dashboard that no
 * longer looks like the picture. Every value shown is a plausible example, not
 * a real customer's data.
 */

/* ------------------------------------------------------------------ bits -- */

const mono = "font-mono text-[11px] leading-[18px]";

/** A terminal, for the install story. Lines starting with $ are commands. */
export function TerminalMock({
  title = "~/acme",
  lines,
  className,
}: {
  title?: string;
  lines: string[];
  className?: string;
}) {
  return (
    <Window className={className} innerClassName="bg-well">
      <div className="flex h-8 items-center px-3.5 font-mono text-[11px] text-ink-10">{title}</div>
      <pre className={cn(mono, "overflow-x-auto px-3.5 pb-4 whitespace-pre")}>
        {lines.map((l, i) => (
          <div
            key={i}
            className={cn(
              l.startsWith("$") ? "text-ink-12" : "text-ink-11",
              l.startsWith("✓") || l.startsWith("◆") ? "text-ok" : "",
            )}
          >
            {l || " "}
          </div>
        ))}
      </pre>
    </Window>
  );
}
