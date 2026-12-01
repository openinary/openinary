"use client";

import * as React from "react";
import { AlertCircle, Loader2, RotateCw } from "lucide-react";

import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";
import type { OpeninaryMediaState } from "@/components/openinary/use-openinary-media";

function formatEta(seconds: number): string {
  if (seconds < 60) return `about ${Math.max(1, Math.round(seconds))} s left`;
  const minutes = Math.round(seconds / 60);
  return `about ${minutes} min left`;
}

function phaseLabel(state: Extract<OpeninaryMediaState, { status: "processing" }>, kind: string) {
  if (state.phase === "waking") return "Starting up…";
  if (state.phase === "queued") return `Waiting to process ${kind}…`;
  return `Processing ${kind}…`;
}

export interface MediaStatusOverlayProps {
  state: OpeninaryMediaState;
  /** "image" or "video", used in the labels. */
  kind: "image" | "video";
  /** Show the label, progress bar and ETA while processing. Default true. */
  showDetails?: boolean;
  onRetry?: () => void;
  className?: string;
}

/**
 * What sits over an `<OpeninaryImage>` or `<OpeninaryVideo>` until it is
 * ready: a pulsing placeholder, the progress of a transformation Openinary is
 * generating, or the error that stopped it. Renders nothing once ready.
 */
export function MediaStatusOverlay({
  state,
  kind,
  showDetails = true,
  onRetry,
  className,
}: MediaStatusOverlayProps) {
  if (state.status === "ready") return null;

  if (state.status === "error") {
    return (
      <div
        role="alert"
        className={cn(
          "absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted p-3 text-center text-xs text-muted-foreground",
          className,
        )}
      >
        <AlertCircle className="size-5 text-destructive" aria-hidden />
        <span>{state.message}</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCw className="size-3" aria-hidden />
            Try again
          </button>
        )}
      </div>
    );
  }

  const details = state.status === "processing" && showDetails;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={state.status === "processing" ? phaseLabel(state, kind) : `Loading ${kind}`}
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted p-3 text-center text-xs text-muted-foreground",
        !details && "animate-pulse",
        className,
      )}
    >
      {details && (
        <>
          <Loader2 className="size-5 animate-spin" aria-hidden />
          <span>{phaseLabel(state, kind)}</span>
          {state.progress !== undefined && state.progress > 0 && (
            <Progress value={Math.round(state.progress * 100)} className="h-1.5 w-full max-w-40" />
          )}
          {state.estimatedSeconds !== undefined && (
            <span className="tabular-nums">{formatEta(state.estimatedSeconds)}</span>
          )}
        </>
      )}
    </div>
  );
}
