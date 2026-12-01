"use client";

import * as React from "react";

/**
 * Loading state of an Openinary image or video URL, shared by
 * `<OpeninaryImage>` and `<OpeninaryVideo>`.
 *
 * The first request for a transformation Openinary has not generated yet
 * answers `202` with a JSON body instead of the media, and an `<img>` or
 * `<video>` reading it just breaks. This hook lets the element load the URL as
 * usual, so a cached transformation costs nothing extra, and only when the
 * element fails does it ask the URL what is going on:
 *
 * - `HEAD` answers `202`: the transformation is being generated. The state
 *   becomes `processing` (with phase, progress and ETA from the response
 *   headers), and the URL is asked again after `Retry-After`.
 * - `HEAD` answers `2xx`: the file is ready, the element is remounted
 *   (`attempt` changes) and loads it.
 * - `HEAD` answers `4xx`/`5xx`: the state becomes `error`.
 * - `HEAD` cannot be read (a self-hosted server whose CORS_ORIGIN does not
 *   list this site): the element itself is retried with backoff, without
 *   progress or ETA.
 *
 * Images and videos follow exactly the same steps: the URL itself is the only
 * thing polled, so no API key ever reaches the browser.
 */

export type OpeninaryMediaPhase = "waking" | "queued" | "processing";

export type OpeninaryMediaState =
  /** The element is loading the URL. */
  | { status: "loading" }
  /** Openinary is generating the transformation. */
  | {
      status: "processing";
      /** Unknown when the response headers could not be read. */
      phase?: OpeninaryMediaPhase;
      /** 0..1, once the encoder reports it. */
      progress?: number;
      /** Typical seconds left, when known. */
      estimatedSeconds?: number;
    }
  | { status: "ready" }
  | {
      status: "error";
      /** HTTP status of the URL, when it answered one. */
      httpStatus?: number;
      message: string;
    };

export interface UseOpeninaryMediaOptions {
  /** Stop waiting for a transformation after this long. Default 15 minutes. */
  timeoutMs?: number;
}

export interface UseOpeninaryMediaResult {
  state: OpeninaryMediaState;
  /**
   * Changes every time the element has to request the URL again. Use it in
   * the element's `key`: a `202` is never cached, so a fresh element fetches
   * the URL anew.
   */
  attempt: number;
  /** Attach to the `<img>` or `<video>`. */
  ref: (element: HTMLImageElement | HTMLVideoElement | null) => void;
  /** Call from `onLoad` (`<img>`) or `onLoadedMetadata` (`<video>`). */
  onLoad: () => void;
  /** Call from the element's `onError`. */
  onError: () => void;
  /** Start over, e.g. from an error state's "Try again" button. */
  retry: () => void;
}

const DEFAULT_TIMEOUT_MS = 15 * 60_000;
/** One object, so setting it again is not a state change. */
const LOADING: OpeninaryMediaState = { status: "loading" };
const READY: OpeninaryMediaState = { status: "ready" };
/** Bounds on how long to wait between two checks, in seconds. */
const MIN_WAIT_S = 1;
const MAX_WAIT_S = 30;
/** First wait when the response cannot be read; doubles up to MAX_WAIT_S. */
const BLIND_FIRST_WAIT_S = 2;

type Probe =
  | {
      kind: "processing";
      retryAfter?: number;
      phase?: OpeninaryMediaPhase;
      progress?: number;
      estimatedSeconds?: number;
    }
  | { kind: "ready" }
  | { kind: "failed"; httpStatus: number }
  /** Network or CORS failure: nothing could be read. */
  | { kind: "unknown" };

function numberHeader(headers: Headers, name: string): number | undefined {
  const raw = headers.get(name);
  if (raw === null || raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function phaseHeader(headers: Headers): OpeninaryMediaPhase | undefined {
  const phase = headers.get("X-Processing-Phase");
  return phase === "waking" || phase === "queued" || phase === "processing"
    ? phase
    : undefined;
}

async function probe(url: string, signal: AbortSignal): Promise<Probe> {
  let response: Response;
  try {
    // HEAD: a ready video must not be downloaded just to learn it is ready.
    response = await fetch(url, {
      method: "HEAD",
      cache: "no-store",
      credentials: "omit",
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    return { kind: "unknown" };
  }
  if (response.status === 202) {
    return {
      kind: "processing",
      retryAfter: numberHeader(response.headers, "Retry-After"),
      phase: phaseHeader(response.headers),
      progress: numberHeader(response.headers, "X-Processing-Progress"),
      estimatedSeconds: numberHeader(response.headers, "X-Processing-Eta"),
    };
  }
  if (response.ok) return { kind: "ready" };
  return { kind: "failed", httpStatus: response.status };
}

function clampWait(seconds: number | undefined, fallback: number): number {
  const value = seconds ?? fallback;
  return Math.min(MAX_WAIT_S, Math.max(MIN_WAIT_S, value)) * 1000;
}

function failureMessage(httpStatus: number): string {
  if (httpStatus === 404) return "Media not found";
  if (httpStatus === 401 || httpStatus === 403) return "Access denied";
  if (httpStatus === 402) return "Quota exceeded";
  if (httpStatus === 429) return "Too many requests";
  if (httpStatus >= 400 && httpStatus < 500) return "Invalid media URL";
  return "Media could not be generated";
}

/** True once the element already failed or loaded before React could listen. */
function settledState(
  element: HTMLImageElement | HTMLVideoElement,
): "loaded" | "failed" | null {
  if (element instanceof HTMLImageElement) {
    if (!element.complete || !element.getAttribute("src")) return null;
    return element.naturalWidth > 0 ? "loaded" : "failed";
  }
  if (element.error) return "failed";
  return element.readyState >= HTMLMediaElement.HAVE_METADATA ? "loaded" : null;
}

export function useOpeninaryMedia(
  src: string | undefined,
  { timeoutMs = DEFAULT_TIMEOUT_MS }: UseOpeninaryMediaOptions = {},
): UseOpeninaryMediaResult {
  const [state, setState] = React.useState<OpeninaryMediaState>(LOADING);
  const [attempt, setAttempt] = React.useState(0);

  const element = React.useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const controller = React.useRef<AbortController | undefined>(undefined);
  /** When the first failure of this URL happened, for the timeout. */
  const waitingSince = React.useRef<number | undefined>(undefined);
  /** The attempt whose failure is already being handled. */
  const handledAttempt = React.useRef<number | undefined>(undefined);
  /** The URL answered 2xx yet the element failed again: it cannot render it. */
  const confirmedReady = React.useRef(false);
  const blindWait = React.useRef(BLIND_FIRST_WAIT_S);
  const attemptRef = React.useRef(attempt);
  attemptRef.current = attempt;

  const stop = React.useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    controller.current?.abort();
    controller.current = undefined;
  }, []);

  const remount = React.useCallback(() => {
    setState(LOADING);
    setAttempt((current) => current + 1);
  }, []);

  const check = React.useCallback(async () => {
    stop();
    if (!src) return;
    waitingSince.current ??= Date.now();
    if (Date.now() - waitingSince.current > timeoutMs) {
      setState({ status: "error", message: "Timed out waiting for the media" });
      return;
    }

    const abort = new AbortController();
    controller.current = abort;
    // currentSrc: with srcSet, the candidate the browser actually picked
    const url = element.current?.currentSrc || src;
    let result: Probe;
    try {
      result = await probe(url, abort.signal);
    } catch {
      return; // aborted: the URL changed or the component unmounted
    }
    if (abort.signal.aborted) return;

    switch (result.kind) {
      case "processing":
        setState({
          status: "processing",
          phase: result.phase,
          progress: result.progress,
          estimatedSeconds: result.estimatedSeconds,
        });
        // Keep asking the URL itself; the element only reloads once it is ready
        timer.current = setTimeout(() => void check(), clampWait(result.retryAfter, 5));
        return;
      case "ready":
        if (confirmedReady.current) {
          setState({ status: "error", message: "This file cannot be displayed" });
          return;
        }
        confirmedReady.current = true;
        remount();
        return;
      case "failed":
        setState({
          status: "error",
          httpStatus: result.httpStatus,
          message: failureMessage(result.httpStatus),
        });
        return;
      case "unknown": {
        setState({ status: "processing" });
        const wait = clampWait(blindWait.current, BLIND_FIRST_WAIT_S);
        blindWait.current = Math.min(MAX_WAIT_S, blindWait.current * 2);
        // The element is the only probe left: reload it after a while
        timer.current = setTimeout(remount, wait);
        return;
      }
    }
  }, [src, timeoutMs, stop, remount]);

  const onError = React.useCallback(() => {
    if (handledAttempt.current === attemptRef.current) return;
    handledAttempt.current = attemptRef.current;
    void check();
  }, [check]);

  const onLoad = React.useCallback(() => {
    stop();
    waitingSince.current = undefined;
    confirmedReady.current = false;
    blindWait.current = BLIND_FIRST_WAIT_S;
    setState(READY);
  }, [stop]);

  const reset = React.useCallback(() => {
    stop();
    waitingSince.current = undefined;
    handledAttempt.current = undefined;
    confirmedReady.current = false;
    blindWait.current = BLIND_FIRST_WAIT_S;
  }, [stop]);

  const retry = React.useCallback(() => {
    reset();
    remount();
  }, [reset, remount]);

  // A new URL starts over.
  React.useEffect(() => {
    reset();
    setState(LOADING);
    return stop;
  }, [src, reset, stop]);

  // Server-rendered markup can finish loading, or fail, before hydration
  // attaches the handlers: read where the element already stands.
  React.useEffect(() => {
    const current = element.current;
    if (!current) return;
    const settled = settledState(current);
    if (settled === "loaded") onLoad();
    else if (settled === "failed") onError();
  }, [attempt, src, onLoad, onError]);

  const ref = React.useCallback((node: HTMLImageElement | HTMLVideoElement | null) => {
    element.current = node;
  }, []);

  return { state, attempt, ref, onLoad, onError, retry };
}
