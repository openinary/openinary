"use client";

/**
 * The playgrounds' results (an image, a video poster, a rendition), made in the browser
 * rather than asked of the transform engine: on the Cloud a transform wakes
 * the container, which costs more than a preview is worth. Same canvas
 * approach as the Cloud's dashboard thumbnails. It follows the engine's resize rules (see
 * core/src/utils/image/resize.ts and effects.ts); the copied URL still
 * runs the real thing.
 */
import { useEffect, useRef, useState } from "react";

import type { Fetched } from "./common";

export interface RenderSpec {
  w: number | null;
  h: number | null;
  fit: "cover" | "contain" | "fill";
  g: "north" | "west" | "east" | "south" | "face" | null;
  fmt: "auto" | "avif" | "webp" | "jpg";
  q: number | null;
  fx: { blur: boolean; sharpen: boolean; grayscale: boolean };
}

/** Output size and the source rectangle drawn into it. */
function layout(W: number, H: number, s: RenderSpec) {
  const full = { sx: 0, sy: 0, sw: W, sh: H };
  if (!s.w && !s.h) return { w: W, h: H, ...full };
  if (!s.w || !s.h) {
    // One side given: the other follows the aspect ratio.
    const k = s.w ? s.w / W : s.h! / H;
    return { w: Math.round(W * k), h: Math.round(H * k), ...full };
  }
  if (s.fit === "fill") return { w: s.w, h: s.h, ...full };
  if (s.fit === "contain") {
    // c_fit: inside the box, never enlarged.
    const k = Math.min(1, s.w / W, s.h / H);
    return { w: Math.round(W * k), h: Math.round(H * k), ...full };
  }
  // cover (c_fill): crop to the box's ratio on the focus side.
  const k = Math.max(s.w / W, s.h / H);
  const sw = s.w / k;
  const sh = s.h / k;
  // ponytail: "face" previews as centre; face detection runs only in the engine.
  const sx = s.g === "west" ? 0 : s.g === "east" ? W - sw : (W - sw) / 2;
  const sy = s.g === "north" ? 0 : s.g === "south" ? H - sh : (H - sh) / 2;
  return { w: s.w, h: s.h, sx, sy, sw, sh };
}

/** A 3x3 sharpen, close to the engine's default unsharp mask. */
function sharpen(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  const src = ctx.getImageData(0, 0, w, h);
  const out = ctx.createImageData(w, h);
  const a = src.data;
  const o = out.data;
  const s = 0.5;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const n = y > 0 ? i - w * 4 : i;
      const so = y < h - 1 ? i + w * 4 : i;
      const we = x > 0 ? i - 4 : i;
      const ea = x < w - 1 ? i + 4 : i;
      for (let c = 0; c < 3; c++) o[i + c] = a[i + c] * (1 + 4 * s) - s * (a[n + c] + a[so + c] + a[we + c] + a[ea + c]);
      o[i + 3] = a[i + 3];
    }
  ctx.putImageData(out, 0, 0);
}

const MIME = { avif: "image/avif", webp: "image/webp", jpg: "image/jpeg", auto: "image/webp" } as const;

export async function renderInBrowser(source: Blob, s: RenderSpec): Promise<Blob> {
  const bmp = await createImageBitmap(source);
  try {
    const L = layout(bmp.width, bmp.height, s);
    const canvas = new OffscreenCanvas(L.w, L.h);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser can't draw the preview");
    const filters = [
      // e_blur's default strength 100 is sigma 5 in the engine.
      s.fx.blur && "blur(5px)",
      s.fx.grayscale && "grayscale(1)",
    ].filter(Boolean);
    if (filters.length) ctx.filter = filters.join(" ");
    if (s.fmt === "jpg") {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, L.w, L.h);
    }
    ctx.imageSmoothingQuality = "high";
    // Canvas blur fades the edges to transparent; the engine's doesn't. A sharp copy underneath fills them.
    if (s.fx.blur) {
      ctx.filter = s.fx.grayscale ? "grayscale(1)" : "none";
      ctx.drawImage(bmp, L.sx, L.sy, L.sw, L.sh, 0, 0, L.w, L.h);
      if (filters.length) ctx.filter = filters.join(" ");
    }
    ctx.drawImage(bmp, L.sx, L.sy, L.sw, L.sh, 0, 0, L.w, L.h);
    ctx.filter = "none";
    if (s.fx.sharpen) sharpen(ctx, L.w, L.h);
    const quality = (s.q ?? 80) / 100;
    const blob = await canvas.convertToBlob({ type: MIME[s.fmt], quality });
    // A browser that can't encode AVIF hands back PNG: WebP is the closer stand-in.
    return blob.type === MIME[s.fmt] ? blob : canvas.convertToBlob({ type: "image/webp", quality });
  } finally {
    bmp.close();
  }
}

/** useTransformed's shape, from the original already on screen. 300 ms after the last change, like the real one. */
export function useBrowserRendered(originalSrc: string | null, spec: RenderSpec | null): Fetched {
  const [state, setState] = useState<Fetched>({ status: "idle", src: null, bytes: null, type: null, error: null });
  const last = useRef<string | null>(null);
  const key = spec && originalSrc ? `${originalSrc}|${JSON.stringify(spec)}` : null;
  useEffect(() => () => {
    if (last.current) URL.revokeObjectURL(last.current);
  }, []);
  useEffect(() => {
    if (!key || !spec || !originalSrc) {
      setState((st) => ({ ...st, status: "idle", error: null }));
      return;
    }
    let stale = false;
    setState((st) => ({ ...st, status: "loading", error: null }));
    const t = setTimeout(async () => {
      try {
        const blob = await renderInBrowser(await (await fetch(originalSrc)).blob(), spec);
        if (stale) return;
        const bmp = await createImageBitmap(blob);
        const dims = { w: bmp.width, h: bmp.height };
        bmp.close();
        const src = URL.createObjectURL(blob);
        if (last.current) URL.revokeObjectURL(last.current);
        last.current = src;
        setState({ status: "ready", src, bytes: blob.size, type: blob.type, error: null, ...dims });
      } catch (e) {
        if (!stale) setState((st) => ({ ...st, status: "error", error: e instanceof Error ? e.message : "Preview failed" }));
      }
    }, 300);
    return () => {
      stale = true;
      clearTimeout(t);
    };
    // key covers spec and originalSrc.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

/**
 * The Videos playground's poster (t_true,tt_), drawn from the source the
 * stage already streams: the frame at `at` seconds, `width` wide. Same idea
 * as the Cloud's video thumbnails.
 */
export async function posterInBrowser(src: string, at: number, width: number): Promise<Blob> {
  const v = document.createElement("video");
  v.crossOrigin = "anonymous";
  v.muted = true;
  v.preload = "auto";
  const once = (ev: string) =>
    new Promise<void>((res, rej) => {
      v.addEventListener(ev, () => res(), { once: true });
      v.addEventListener("error", () => rej(new Error("This video can't be read in the browser")), { once: true });
    });
  try {
    const loaded = once("loadeddata");
    v.src = src;
    await loaded;
    const seeked = once("seeked");
    v.currentTime = Math.min(at, Math.max(0, v.duration - 0.05));
    await seeked;
    // The engine never enlarges a poster past the source.
    const w = Math.min(width, v.videoWidth);
    const h = Math.round((w * v.videoHeight) / (v.videoWidth || 1));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser can't draw the preview");
    ctx.drawImage(v, 0, 0, w, h);
    return await canvas.convertToBlob({ type: "image/webp", quality: 0.8 });
  } finally {
    v.removeAttribute("src");
    v.load();
  }
}

/** useTransformed's shape for a poster; null src or at: idle. */
export function useBrowserPoster(src: string | null, at: number | null, width: number): Fetched {
  const [state, setState] = useState<Fetched>({ status: "idle", src: null, bytes: null, type: null, error: null });
  const last = useRef<string | null>(null);
  useEffect(() => () => {
    if (last.current) URL.revokeObjectURL(last.current);
  }, []);
  useEffect(() => {
    if (!src || at == null) {
      setState((st) => ({ ...st, status: "idle", error: null }));
      return;
    }
    let stale = false;
    setState((st) => ({ ...st, status: "loading", error: null }));
    const t = setTimeout(async () => {
      try {
        const blob = await posterInBrowser(src, at, width);
        if (stale) return;
        const url = URL.createObjectURL(blob);
        if (last.current) URL.revokeObjectURL(last.current);
        last.current = url;
        setState({ status: "ready", src: url, bytes: blob.size, type: blob.type, error: null });
      } catch (e) {
        if (!stale) setState((st) => ({ ...st, status: "error", error: e instanceof Error ? e.message : "Preview failed" }));
      }
    }, 300);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [src, at, width]);
  return state;
}

/**
 * One Videos playground rendition (w_, so_/eo_, f_), encoded in the browser
 * with Mediabunny (WebCodecs), the library the Cloud's video thumbnails use.
 * Reads the source by byte ranges from the URL the stage already streams.
 * Never uploaded: the copied URL still has the engine make the real one.
 * Same codec and constant quality as the engine's default, so its size is a fair estimate.
 */
export async function renditionInBrowser(
  src: string,
  opts: { width: number; so: number; eo: number | null; webm: boolean },
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const mb = await import("mediabunny");
  const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.UrlSource(src) });
  const output = new mb.Output({
    format: opts.webm ? new mb.WebMOutputFormat() : new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new mb.BufferTarget(),
  });
  try {
    const conversion = await mb.Conversion.init({
      input,
      output,
      video: async (track) => {
        // The engine never enlarges a rendition past the source.
        const sw = await track.getDisplayWidth();
        const width = Math.min(opts.width, sw);
        const pixels = width * Math.round(((await track.getDisplayHeight()) * width) / sw);
        // The engine's codec, at a bitrate that lands near its default (q 60 = CRF 31) sizes. Not
        // WebCodecs' constant-quality mode: Chrome's VP9 one came out 4x the engine's size, and its
        // variable VP9 bitrate overshoots, so VP9 gets a constant one (measured ~2x over nominal).
        return {
          width,
          forceTranscode: true,
          codec: opts.webm ? "vp9" : "avc",
          quality: opts.webm
            ? new mb.Quality({ bitrate: Math.round(pixels * 0.9), bitrateMode: "constant" })
            : new mb.Quality("low"),
        };
      },
      ...((opts.so > 0 || opts.eo != null) && { trim: { start: opts.so, ...(opts.eo != null && { end: opts.eo }) } }),
      showWarnings: false,
    });
    if (!conversion.isValid) throw new Error("This browser can't encode this video");
    conversion.onProgress = (p) => onProgress(p * 100);
    const cancel = () => void conversion.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    await conversion.execute();
    signal.removeEventListener("abort", cancel);
    const buffer = output.target.buffer;
    if (!buffer) throw new Error("The encoder returned nothing");
    return new Blob([buffer], { type: opts.webm ? "video/webm" : "video/mp4" });
  } finally {
    input.dispose();
  }
}

export type LocalRendition =
  | { kind: "processing"; progress: number }
  | { kind: "ready"; size: number; src: string }
  | { kind: "failed"; error: string };

const STORE = "playground-renditions";
const storeKey = (scope: string, key: string) =>
  `${location.origin}/__rendition?src=${encodeURIComponent(scope)}&seg=${encodeURIComponent(key)}`;

/**
 * Renditions encoded here, by transform segment, for the source at `scope`. Kept in this browser's
 * Cache Storage so they survive a reload; never uploaded.
 */
// ponytail: entries outlive a deleted or replaced file; add a sweep if the cache ever grows noticeably.
export function useBrowserRenditions(scope: string | null) {
  const [byKey, setByKey] = useState<Record<string, LocalRendition>>({});
  const live = useRef({ urls: [] as string[], ctrls: [] as AbortController[] });
  useEffect(() => {
    setByKey({});
    const cur = live.current;
    let gone = false;
    if (scope && typeof caches !== "undefined") {
      void (async () => {
        const cache = await caches.open(STORE);
        for (const req of await cache.keys()) {
          const u = new URL(req.url);
          if (u.searchParams.get("src") !== scope) continue;
          const blob = await (await cache.match(req))?.blob();
          if (!blob || gone) continue;
          const url = URL.createObjectURL(blob);
          cur.urls.push(url);
          const key = u.searchParams.get("seg") ?? "";
          setByKey((m) => (m[key] ? m : { ...m, [key]: { kind: "ready", size: blob.size, src: url } }));
        }
      })().catch(() => {});
    }
    return () => {
      gone = true;
      for (const c of cur.ctrls) c.abort();
      for (const u of cur.urls) URL.revokeObjectURL(u);
      live.current = { urls: [], ctrls: [] };
    };
  }, [scope]);

  const generate = async (key: string, opts: Parameters<typeof renditionInBrowser>[1]) => {
    if (!scope) return;
    const ctrl = new AbortController();
    live.current.ctrls.push(ctrl);
    const set = (r: LocalRendition) => !ctrl.signal.aborted && setByKey((m) => ({ ...m, [key]: r }));
    set({ kind: "processing", progress: 0 });
    try {
      const blob = await renditionInBrowser(scope, opts, (progress) => set({ kind: "processing", progress }), ctrl.signal);
      if (typeof caches !== "undefined")
        await caches
          .open(STORE)
          .then((c) => c.put(storeKey(scope, key), new Response(blob, { headers: { "content-type": blob.type } })))
          .catch(() => {});
      const url = URL.createObjectURL(blob);
      live.current.urls.push(url);
      set({ kind: "ready", size: blob.size, src: url });
    } catch (e) {
      set({ kind: "failed", error: e instanceof Error ? e.message : "Encoding failed" });
    }
  };
  return { get: (key: string): LocalRendition | undefined => byKey[key], generate };
}
