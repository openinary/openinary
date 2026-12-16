"use client";

import { useEffect, useState } from "react";

import type { Spec } from "@/lib/demo-media";

/**
 * The demo's results are drawn here, in the visitor's browser, and their
 * weights are the weights of those drawings. Same canvas approach and resize
 * rules as the dashboard's playground (packages/dashboard, browser-render.ts);
 * the engine itself also compares AVIF, which browsers can't encode.
 */
export type Rendered = { src: string; bytes: number; w: number; h: number; format: string };

async function draw(src: string, s: Spec): Promise<Rendered> {
  const bmp = await createImageBitmap(await (await fetch(src)).blob());
  try {
    const { width: W, height: H } = bmp;
    let box = { w: W, h: H, sx: 0, sy: 0, sw: W, sh: H };
    if (s.w && s.h) {
      const k = Math.max(s.w / W, s.h / H);
      const [sw, sh] = [s.w / k, s.h / k];
      box = { w: s.w, h: s.h, sx: (W - sw) / 2, sy: (H - sh) / 2, sw, sh };
    } else if (s.w || s.h) {
      const k = s.w ? s.w / W : s.h! / H;
      box = { ...box, w: Math.round(W * k), h: Math.round(H * k) };
    }
    const canvas = document.createElement("canvas");
    canvas.width = box.w;
    canvas.height = box.h;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    if (s.fmt === "jpg") {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, box.w, box.h);
    }
    if (s.round) {
      const r = Math.min(box.w, box.h) / 2;
      ctx.beginPath();
      ctx.roundRect(0, 0, box.w, box.h, r);
      ctx.clip();
    }
    ctx.filter = [s.blur && "blur(5px)", s.gray && "grayscale(1)"].filter(Boolean).join(" ") || "none";
    ctx.drawImage(bmp, box.sx, box.sy, box.sw, box.sh, 0, 0, box.w, box.h);
    const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, (s.q ?? 80) / 100));
    const want = s.fmt === "jpg" ? "image/jpeg" : "image/webp";
    let blob = await encode(want);
    // Safari can't encode WebP and hands back a PNG: JPEG is the closer weight.
    if (blob && blob.type !== want && !s.round) blob = await encode("image/jpeg");
    if (!blob) throw new Error("This browser can't draw the preview");
    const format = { "image/webp": "WebP", "image/jpeg": "JPEG", "image/png": "PNG" }[blob.type] ?? blob.type;
    return { src: URL.createObjectURL(blob), bytes: blob.size, w: box.w, h: box.h, format };
  } finally {
    bmp.close();
  }
}

/** The last finished result stays up while the next one is drawn. */
export function useRendered(src: string | undefined, spec: Spec) {
  const [result, setResult] = useState<(Rendered & { key: string }) | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const key = `${src}|${JSON.stringify(spec)}`;
  useEffect(() => {
    if (!src) return;
    let stale = false;
    const timer = setTimeout(() => {
      draw(src, spec).then(
        (r) => {
          if (stale) return URL.revokeObjectURL(r.src);
          setResult({ ...r, key });
        },
        () => !stale && setFailed(key),
      );
    }, 120);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // key covers src and spec.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!result) return;
    return () => URL.revokeObjectURL(result.src);
  }, [result]);
  return { result, busy: result?.key !== key && failed !== key, failed: failed === key };
}
