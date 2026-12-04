"use client";

/**
 * Images: one of the user's images, transformed for real through the URL
 * grammar (@openinary/core/url/grammar), with the original beside it.
 */
import { isTransformSegment } from "@openinary/core/url/grammar";
import { formatFileSize } from "@openinary/ui";
import { useEffect, useState } from "react";

import { useDocumentTitle } from "../../hooks/use-document-title";
import { useDashboard } from "../../adapter";
import { useDeliveryBase } from "../../hooks/use-delivery-base";
import { Btn, cx, I, Seg, Sk } from "../primitives";
import { useViewport } from "../viewport";
import { useBrowserRendered } from "./browser-render";
import {
  AssetChip,
  AssetGate,
  AssetPicker,
  type CodeTab,
  DocsBtn,
  deliveryUrl,
  docs,
  PageHead,
  savedPct,
  UrlCard,
  usePlaygroundAsset,
  useTransformed,
} from "./common";

type Fit = "cover" | "contain" | "fill";
type Fmt = "auto" | "avif" | "webp" | "jpg";
/** The g_ values a crop can lean toward: the four edges, and a face. */
type Grav = "north" | "west" | "east" | "south" | "face";
type Fx = "blur" | "sharpen" | "grayscale";
type PresetKey = "custom" | "thumb" | "og" | "avatar" | "retina";

interface ImgState {
  preset: PresetKey;
  w: number | null;
  h: number | null;
  fit: Fit;
  g: Grav | null;
  fmt: Fmt;
  /** null: the engine picks the quality for the content. */
  q: number | null;
  fx: Record<Fx, boolean>;
}

const NO_FX = { blur: false, sharpen: false, grayscale: false };
const PRESETS: Record<PresetKey, { l: string } & Omit<ImgState, "preset" | "fx">> = {
  custom: { l: "Custom", w: 800, h: null, fit: "cover", g: null, fmt: "auto", q: null },
  thumb: { l: "Thumbnail", w: 200, h: 200, fit: "cover", g: null, fmt: "webp", q: 70 },
  og: { l: "OG image", w: 1200, h: 630, fit: "cover", g: null, fmt: "jpg", q: 85 },
  avatar: { l: "Avatar", w: 128, h: 128, fit: "cover", g: "face", fmt: "auto", q: 80 },
  retina: { l: "Retina hero", w: 2400, h: null, fit: "contain", g: null, fmt: "avif", q: 70 },
};
const fromPreset = (k: PresetKey): ImgState => {
  const { l: _l, ...p } = PRESETS[k];
  return { preset: k, ...p, fx: { ...NO_FX } };
};

/** The transformation, in the grammar's own key order. Cover is the engine's default crop (c_fill). */
export function imageToks(s: ImgState): string[] {
  const t: string[] = [];
  if (s.w) t.push(`w_${s.w}`);
  if (s.h) t.push(`h_${s.h}`);
  if (s.w && s.h && s.fit !== "cover") t.push(`c_${s.fit === "contain" ? "fit" : "scale"}`);
  if (s.w && s.h && s.fit === "cover" && s.g) t.push(`g_${s.g}`);
  t.push(`f_${s.fmt}`);
  if (s.q != null) t.push(`q_${s.q}`);
  for (const k of ["blur", "sharpen", "grayscale"] as Fx[]) if (s.fx[k]) t.push(`e_${k}`);
  return t;
}

const FMT_LABEL: Record<string, string> = { "image/avif": "AVIF", "image/webp": "WebP", "image/jpeg": "JPG", "image/png": "PNG", "image/gif": "GIF" };
const extLabel = (path: string) => path.split(".").pop()?.toUpperCase() ?? "";

/** Grid cells of the focus control: only the five g_ directions the engine has. */
const FOCUS: (Grav | "center" | null)[] = [null, "north", null, "west", "center", "east", null, "south", null];

export function ImagesPage() {
  useDocumentTitle("Images");
  const { analytics, previewInBrowser } = useDashboard();
  const base = useDeliveryBase();
  const vp = useViewport();
  const asset = usePlaygroundAsset("image");
  const file = asset.file;
  const [picker, setPicker] = useState(false);
  const [s, setS] = useState<ImgState>(() => fromPreset("custom"));
  const [view, setView] = useState<"result" | "original" | "side">("side");
  const [tab, setTab] = useState<CodeTab>("url");
  const [orig, setOrig] = useState<{ w: number; h: number } | null>(null);
  const [res, setRes] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => analytics?.playgroundOpened("images"), [analytics]);
  useEffect(() => setOrig(null), [file?.path]);

  const change = (patch: Partial<ImgState>, op: string, value: string) => {
    setS((cur) => ({ ...cur, ...patch, preset: "custom" }));
    analytics?.playgroundTransformApplied({ surface: "images", op, value, asset: "own" });
  };
  const toks = imageToks(s);
  const valid = isTransformSegment(toks.join(","));
  const url = base && file && valid ? deliveryUrl(base, toks.join(","), file.path) : null;
  const origUrl = base && file ? deliveryUrl(base, "", file.path) : null;
  const origOut = useTransformed(origUrl);
  const origSrc = origOut.src ?? (origOut.status === "error" ? origUrl : null);
  const served = useTransformed(previewInBrowser ? null : url);
  const drawn = useBrowserRendered(previewInBrowser && valid ? origOut.src : null, s);
  const out = previewInBrowser ? drawn : served;
  const saved = savedPct(file?.size, out.bytes);
  const cropping = !!(s.w && s.h);

  const sizeLine =
    file && out.status === "ready" ? (
      <span className="pg-sizes num">
        {file.size != null && <span className="q">{formatFileSize(file.size)}</span>}
        <I n="arrowr" s="xs" />
        <span>{formatFileSize(out.bytes ?? 0)}</span>
        {saved != null && (
          <span className={saved >= 0 ? "pg-good" : "pg-bad"}>
            {saved >= 0 ? "−" : "+"}
            {Math.abs(saved)}%
          </span>
        )}
      </span>
    ) : (file || asset.loading) && out.status !== "error" ? (
      <Sk w={120} />
    ) : null;

  // Side by side scales the result against the original, so its size reads at a glance.
  const BOX = vp === "mobile" ? 260 : 380;
  const oDim = origOut.w && origOut.h ? { w: origOut.w, h: origOut.h } : orig;
  const rDim = out.w && out.h ? { w: out.w, h: out.h } : res;
  const resW = rDim && oDim ? Math.max(48, Math.min(BOX, Math.round((BOX * rDim.w) / oDim.w))) : 120;

  const original = origUrl && !origSrc ? (
    <FramePlaceholder label="Loading…" />
  ) : origSrc ? (
    <figure className="pg-fig">
      <div className="pg-imgframe">
        <img src={origSrc} alt="Original" style={fit(oDim, view === "side" ? BOX : undefined)} onLoad={(e) => setOrig({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
      </div>
      <figcaption className="cap">
        Original{oDim && ` · ${oDim.w}×${oDim.h}`} · {extLabel(file?.path ?? "")}
      </figcaption>
    </figure>
  ) : null;
  const result =
    out.status === "error" ? (
      <div className="pg-gate sm">
        <I n="alert" />
        <b>This transformation failed</b>
        <span className="q mono pg-err">{out.error}</span>
      </div>
    ) : out.src && (view !== "side" || oDim) ? (
      <figure className={cx("pg-fig", out.status !== "ready" && "pg-busy")}>
        <div className="pg-imgframe">
          <img
            src={out.src}
            alt="Result"
            style={fit(rDim, view === "side" ? resW : undefined)}
            onLoad={(e) => setRes({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          />
        </div>
        <figcaption className="cap">
          Result{rDim && ` · ${rDim.w}×${rDim.h}`} · {FMT_LABEL[out.type ?? ""] ?? out.type}
          {out.status === "processing" && " · processing"}
          {previewInBrowser && " · preview"}
        </figcaption>
      </figure>
    ) : (
      <FramePlaceholder label={out.status === "processing" ? "Processing…" : "Loading…"} />
    );

  return (
    <div className="page">
      <PageHead icon="image" title="Images">
        <DocsBtn href={docs("media-transformations/image-transformations")} />
        <Btn icon="pick" onClick={() => setPicker(true)}>
          Pick an asset
        </Btn>
      </PageHead>
      <div className="toolbar">
        <AssetChip kind="image" file={file} loading={asset.loading} meta={file?.size != null ? formatFileSize(file.size) : undefined} onClick={() => setPicker(true)} />
        <span className="f pg-tl">Presets</span>
        <Seg<PresetKey>
          label="Presets"
          options={Object.entries(PRESETS).map(([k, v]) => [k as PresetKey, v.l] as const)}
          value={s.preset}
          onChange={(k) => {
            setS(fromPreset(k));
            analytics?.playgroundTransformApplied({ surface: "images", op: "preset", value: k, asset: "own" });
          }}
        />
      </div>
      <div className="play">
        <div className="tray nohead">
          <div className="tb">
            <div className="ctrl">
              <div className="ch">Resize</div>
              <div className="pg-two">
                <NumField k="W" value={s.w} onChange={(w) => change({ w }, "w", String(w ?? "auto"))} />
                <NumField k="H" value={s.h} onChange={(h) => change({ h }, "h", String(h ?? "auto"))} />
              </div>
              <Seg<Fit>
                className="full"
                label="Fit"
                options={[
                  ["cover", "Cover"],
                  ["contain", "Contain"],
                  ["fill", "Fill"],
                ]}
                value={s.fit}
                onChange={(fit) => change({ fit }, "c", fit)}
              />
              <div className={cx("pg-focus-row", !(cropping && s.fit === "cover") && "pg-off")} title={cropping ? undefined : "Set a height to crop"}>
                <span className="q">Focus</span>
                <div className="focus pg-focus" role="radiogroup" aria-label="Focus">
                  {FOCUS.map((g, i) =>
                    g ? (
                      <button
                        key={i}
                        type="button"
                        role="radio"
                        aria-label={g}
                        aria-checked={(s.g ?? "center") === g}
                        className={cx((s.g ?? "center") === g && "on")}
                        onClick={() => change({ g: g === "center" ? null : g }, "g", g)}
                      />
                    ) : (
                      <i key={i} className="pg-nofocus" />
                    ),
                  )}
                </div>
                <button
                  type="button"
                  className={cx("badge pg-face", s.g === "face" && "on")}
                  aria-pressed={s.g === "face"}
                  onClick={() => change({ g: s.g === "face" ? null : "face" }, "g", "face")}
                >
                  Auto (face)
                </button>
              </div>
            </div>
            <div className="ctrl">
              <div className="ch">Format</div>
              <Seg<Fmt>
                className="full"
                label="Format"
                options={[
                  ["auto", "Auto"],
                  ["avif", "AVIF"],
                  ["webp", "WebP"],
                  ["jpg", "JPG"],
                ]}
                value={s.fmt}
                onChange={(fmt) => change({ fmt }, "f", fmt)}
              />
            </div>
            <div className="ctrl">
              <div className="ch">
                Quality
                {s.q != null && (
                  <button type="button" className="pg-link" onClick={() => change({ q: null }, "q", "auto")}>
                    Auto
                  </button>
                )}
              </div>
              <div className="pg-q">
                <div className="range">
                  <i style={{ width: `${s.q ?? 80}%` }} />
                  <b style={{ left: `${s.q ?? 80}%` }} />
                  <input type="range" min={1} max={100} value={s.q ?? 80} aria-label="Quality" onChange={(e) => change({ q: Number(e.target.value) }, "q", e.target.value)} />
                </div>
                <span className="mono num pg-qv">{s.q ?? "Auto"}</span>
              </div>
            </div>
            <div className="ctrl">
              <div className="ch">Effects</div>
              {(["blur", "sharpen", "grayscale"] as Fx[]).map((k) => (
                <label key={k} className="pg-tg">
                  {k === "blur" ? "Blur" : k === "sharpen" ? "Sharpen" : "Grayscale"}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={s.fx[k]}
                    className={cx("toggle", s.fx[k] && "on")}
                    onClick={() => change({ fx: { ...s.fx, [k]: !s.fx[k] } }, "e", k)}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="stack pg-stack">
          <div className="tray">
            <div className="th pg-ch">
              <Seg
                label="View"
                options={[
                  ["result", "Result"],
                  ["original", "Original"],
                  ["side", "Side by side"],
                ]}
                value={view}
                onChange={setView}
              />
              {sizeLine}
            </div>
            <div className={cx("tb stage pg-stage", view === "side" && "pg-side")}>
              {!file ? (
                asset.loading ? (
                  <>
                    {view !== "result" && <FramePlaceholder label="Original" />}
                    {view !== "original" && <FramePlaceholder label="Result" />}
                  </>
                ) : (
                  <AssetGate kind="image" state={asset} onPick={() => setPicker(true)} />
                )
              ) : (
                <>
                  {view !== "result" && original}
                  {view !== "original" && result}
                </>
              )}
            </div>
          </div>
          <UrlCard
            id="pg-url-image"
            base={base}
            toks={toks}
            path={file?.path ?? null}
            emptyText={asset.loading ? null : "Pick an image to see its URL."}
            tab={tab}
            onTab={setTab}
            snippets={(u) => imageSnippets(u, rDim ?? (s.w ? { w: s.w, h: s.h ?? 0 } : null))}
            onCopied={(t) => analytics?.playgroundUrlCopied({ surface: "images", op: t, asset: "own" })}
          />
        </div>
      </div>
      <AssetPicker kind="image" open={picker} onOpenChange={setPicker} current={file?.path ?? null} onPick={asset.pick} />
    </div>
  );
}

function imageSnippets(url: string, size: { w: number; h: number } | null) {
  const w = size?.w ? ` width={${size.w}}` : "";
  const h = size?.h ? ` height={${size.h}}` : "";
  const wh = `${size?.w ? ` width="${size.w}"` : ""}${size?.h ? ` height="${size.h}"` : ""}`;
  return {
    // Already optimized by Openinary: next/image must not re-encode it.
    next: `import Image from "next/image";\n\n<Image src="${url}" alt=""${w}${h} unoptimized />`,
    react: `<img src="${url}" alt=""${w}${h} loading="lazy" />`,
    html: `<img src="${url}" alt=""${wh} loading="lazy">`,
  };
}

/** W / H field: a number in pixels, empty for auto. */
function NumField({ k, value, onChange }: { k: string; value: number | null; onChange: (v: number | null) => void }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => setText(value == null ? "" : String(value)), [value]);
  const commit = () => {
    const n = Math.round(Number(text));
    const v = text.trim() === "" || !Number.isFinite(n) || n <= 0 ? null : Math.min(n, 8192);
    if (v !== value) onChange(v);
    else setText(value == null ? "" : String(value));
  };
  return (
    <label className="input pg-num">
      <span className="k">{k}</span>
      <input
        className="v31-bare num"
        inputMode="numeric"
        placeholder="auto"
        aria-label={k === "W" ? "Width in pixels" : "Height in pixels"}
        value={text}
        onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ""))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
    </label>
  );
}

/**
 * An image's box from its known pixel size: the picture's final size from the
 * first frame, within the frame (--fh tall) and `cap` wide.
 */
function fit(d: { w: number; h: number } | null, cap?: number): React.CSSProperties | undefined {
  if (!d) return cap ? { maxWidth: cap } : undefined;
  return { width: `min(100%, ${Math.min(cap ?? d.w, d.w)}px, calc(var(--fh) * ${d.w / d.h}))`, height: "auto", aspectRatio: `${d.w} / ${d.h}` };
}

/** A figure still loading: the same frame and caption line as the loaded one. */
function FramePlaceholder({ label }: { label: string }) {
  return (
    <div className="pg-fig">
      <div className="pg-imgframe">
        <Sk w="70%" h={140} r={4} />
      </div>
      <div className="cap">{label}</div>
    </div>
  );
}
