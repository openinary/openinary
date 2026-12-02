"use client";

import { Button, cn, formatFileSize } from "@openinary/ui";
import { Check, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/** One bucket's footprint, as measured last; null fields until it was. */
export type BucketStorage = {
  storageBytes: number;
  storageFileCount: number;
  cacheBytes: number;
  cacheFileCount: number;
  /** When it was measured, null if never. */
  updatedAt: string | null;
};

/** How long "Hold to clear" must be held. */
const HOLD_MS = 1100;

export const ago = (iso: string) => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes < 60) return rtf.format(-minutes, "minute");
  if (minutes < 1440) return rtf.format(-Math.round(minutes / 60), "hour");
  return rtf.format(-Math.round(minutes / 1440), "day");
};

const plural = (count: number, noun: string) =>
  `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;

/**
 * What a bucket stores, files and cached transformations, with the cache's one
 * action: in each bucket's details, Cloud and self-hosted. Without
 * `onRecalculate`/`onClear` (a read-only role) it only shows the figures.
 */
export function StorageMeter({
  storage,
  recalculating,
  clearing,
  onRecalculate,
  onClear,
}: {
  storage: BucketStorage | null;
  recalculating?: boolean;
  clearing?: boolean;
  onRecalculate?: () => void;
  onClear?: () => void;
}) {
  const measured = !!storage?.updatedAt;
  const s = storage ?? { storageBytes: 0, storageFileCount: 0, cacheBytes: 0, cacheFileCount: 0, updatedAt: null };
  const total = s.storageBytes + s.cacheBytes;
  return (
    <section className="ds-tile p-4">
      <div className="mb-3 flex items-baseline gap-2">
        <span className="font-semibold text-[22px]/7 tabular-nums tracking-tight">
          {measured ? formatFileSize(total) : "—"}
        </span>
        <span className="text-[13px] text-ds-faint">{measured ? "stored" : "Not measured yet"}</span>
        <span className="ml-auto flex items-center gap-1 text-[12px] text-ds-faint">
          {recalculating ? "Measuring" : s.updatedAt && ago(s.updatedAt)}
          {onRecalculate && (
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              aria-label="Recalculate"
              title="Recalculate"
              disabled={recalculating}
              onClick={onRecalculate}
            >
              <RefreshCw className={cn("size-3.5", recalculating && "animate-spin")} />
            </Button>
          )}
        </span>
      </div>

      <div
        role="img"
        aria-label={`${formatFileSize(s.storageBytes)} of files, ${formatFileSize(s.cacheBytes)} of cache`}
        className="flex h-2 overflow-hidden rounded-full bg-ds-subtle"
      >
        {total > 0 && (
          <>
            <i
              className="h-full bg-ds-blue transition-[flex-grow] duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
              style={{ flexGrow: s.storageBytes / total, flexBasis: 0 }}
            />
            <i
              className={cn(
                "h-full bg-violet-400 transition-[flex-grow] duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
                s.cacheBytes > 0 && "ml-0.5",
              )}
              style={{ flexGrow: s.cacheBytes / total, flexBasis: 0 }}
            />
          </>
        )}
      </div>

      <div className="mt-3.5 grid grid-cols-2">
        <div className="pr-3">
          <Legend color="bg-ds-blue" label="Files" />
          <p className="mt-0.5 font-medium text-[15px]/6 tabular-nums">
            {measured ? formatFileSize(s.storageBytes) : "—"}
          </p>
          <p className="text-[12px] text-ds-faint tabular-nums">{measured && plural(s.storageFileCount, "file")}</p>
        </div>
        <div className="border-ds-divider border-l pl-3.5">
          <Legend color="bg-violet-400" label="Cache" />
          <p className="mt-0.5 font-medium text-[15px]/6 tabular-nums">
            {measured ? formatFileSize(s.cacheBytes) : "—"}
          </p>
          <p className="text-[12px] text-ds-faint tabular-nums">{measured && plural(s.cacheFileCount, "cached file")}</p>
          {onClear && (
            <HoldButton disabled={s.cacheFileCount === 0 || !!clearing} onHeld={onClear}>
              {clearing ? "Clearing..." : s.cacheFileCount === 0 ? "Nothing cached" : "Hold to clear"}
            </HoldButton>
          )}
        </div>
      </div>
    </section>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <p className="flex items-center gap-1.5 text-[12px] text-ds-muted">
      <span className={cn("size-2 rounded-[2px]", color)} />
      {label}
    </p>
  );
}

/**
 * Clears only after being held for HOLD_MS, by pointer or by Space/Enter, so
 * one stray click never empties a cache. Letting go early cancels.
 */
function HoldButton({
  disabled,
  onHeld,
  children,
}: {
  disabled: boolean;
  onHeld: () => void;
  children: React.ReactNode;
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = () => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      setHolding(false);
      onHeld();
    }, HOLD_MS);
  };
  const stop = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
  };
  useEffect(() => stop, []);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled}
      className={cn(
        "relative mt-2.5 w-full touch-none select-none overflow-hidden transition-transform duration-150",
        holding && "scale-[0.98]",
      )}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={stop}
      onBlur={stop}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 origin-left bg-violet-400/20",
          holding ? "scale-x-100 transition-transform ease-linear" : "scale-x-0 transition-transform duration-200 ease-out",
        )}
        style={holding ? { transitionDuration: `${HOLD_MS}ms` } : undefined}
      />
      <span className="relative">{children}</span>
    </Button>
  );
}

/**
 * Lucide's Copy is too heavy beside 12px mono text: a smaller front square
 * and only the visible corner of the back one, at a hairline stroke.
 */
function CopyGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true" className={className}>
      <rect x="4.5" y="4.5" width="6" height="6" rx="1.25" />
      <path d="M7.5 2.75V2.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h.25" strokeLinecap="round" />
    </svg>
  );
}

/** A mono value that copies on click; the icon only shows on hover or focus. */
export function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={copied ? "Copied" : "Copy"}
      aria-label={`Copy ${value}`}
      className="group flex max-w-full cursor-pointer items-center gap-1.5 font-mono text-[12px] text-ds-secondary"
      onClick={() =>
        navigator.clipboard.writeText(value).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          },
          () => toast.error("Couldn't copy"),
        )
      }
    >
      <span className="truncate">{value}</span>
      {copied ? (
        <Check className="size-[11px] shrink-0" strokeWidth={1.5} />
      ) : (
        <CopyGlyph className="size-[11px] shrink-0 opacity-0 transition-opacity duration-150 group-focus-visible:opacity-100 group-hover:opacity-100" />
      )}
    </button>
  );
}
