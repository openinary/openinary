"use client";

/**
 * Videos: a small editor over one of the user's videos. Trim on the timeline
 * (drag the handles or the kept range), click the strip to seek, set the
 * poster frame at the playhead. so_/eo_/tt_ follow in the URL, and each
 * rendition's real status comes from /video-status.
 */
import { encodePath, formatFileSize, useOpeninary } from "@openinary/ui";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMaskInput } from "use-mask-input";

import { useDocumentTitle } from "../../hooks/use-document-title";
import { useDashboard } from "../../adapter";
import { useDeliveryBase } from "../../hooks/use-delivery-base";
import { Badge, Btn, cx, I, Seg, Sk } from "../primitives";
import { useBrowserPoster, useBrowserRenditions } from "./browser-render";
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

type Rend = "360p" | "720p" | "1080p";
type VFmt = "auto" | "mp4" | "webm";
type VPreset = "original" | "mobile" | "web" | "teaser" | "custom";
const REND: Record<Rend, number> = { "360p": 640, "720p": 1280, "1080p": 1920 };
const VPRE: Record<Exclude<VPreset, "custom">, { l: string; rend: Rend; teaser?: boolean }> = {
  original: { l: "Original", rend: "1080p" },
  mobile: { l: "Mobile", rend: "360p" },
  web: { l: "Web", rend: "720p" },
  teaser: { l: "Teaser 15 s", rend: "720p", teaser: true },
};

interface VidState {
  preset: VPreset;
  rend: Rend;
  fmt: VFmt;
  poster: boolean;
  /** Poster time, seconds. */
  tt: number;
  /** Trim, whole seconds (so_/eo_ take integers). eo null: to the end. */
  so: number;
  eo: number | null;
}

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const mmssc = (t: number) => `${mmss(t)}.${String(Math.floor((t % 1) * 100)).padStart(2, "0")}`;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The transformation. Auto format is the engine's default (mp4), so it adds nothing. */
export function videoToks(s: VidState, rend: Rend, dur: number | null): string[] {
  const t = [`w_${REND[rend]}`];
  if (s.poster) return [...t, "t_true", `tt_${Math.round(s.tt * 10) / 10}`];
  if (s.so > 0 || s.eo != null) t.push(`so_${s.so}`, `eo_${s.eo ?? Math.ceil(dur ?? s.so + 1)}`);
  if (s.fmt !== "auto") t.push(`f_${s.fmt}`);
  return t;
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

type RendStatus =
  | { kind: "none" }
  | { kind: "processing"; progress: number }
  | { kind: "ready"; size: number | null }
  | { kind: "failed"; error: string };

export function VideosPage() {
  useDocumentTitle("Videos");
  const { analytics, previewInBrowser } = useDashboard();
  const base = useDeliveryBase();
  const { apiBaseUrl, fetch: fetchImpl } = useOpeninary();
  const queryClient = useQueryClient();
  const asset = usePlaygroundAsset("video");
  const file = asset.file;
  const [picker, setPicker] = useState(false);
  const [s, setS] = useState<VidState>({ preset: "web", rend: "720p", fmt: "auto", poster: false, tt: 5, so: 0, eo: null });
  const [tab, setTab] = useState<CodeTab>("url");
  const [dur, setDur] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);

  const vidRef = useRef<HTMLVideoElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const labRef = useRef<HTMLSpanElement>(null);
  const curRef = useRef<HTMLSpanElement>(null);
  const ph = useRef(0);

  useEffect(() => analytics?.playgroundOpened("videos"), [analytics]);
  useEffect(() => {
    setDur(null);
    setPlaying(false);
    ph.current = 0;
    setS((c) => ({ ...c, so: 0, eo: null, tt: 5 }));
  }, [file?.path]);

  const D = dur ?? 0;
  const eoEff = s.eo ?? D;
  const trimmed = s.so > 0 || s.eo != null;
  const change = (patch: Partial<VidState>, op: string, value: string) => {
    setS((c) => ({ ...c, ...patch, preset: "custom" }));
    analytics?.playgroundTransformApplied({ surface: "videos", op, value, asset: "own" });
  };

  // Renditions: the same trim and format at each width. Debounced: a drag on the timeline is one request, not fifty.
  const rendSegs = useDebounced(
    (Object.keys(REND) as Rend[]).map((r) => videoToks({ ...s, poster: false }, r, dur).join(",")),
    400,
  );
  const statusKey = (seg: string) => ["v31-video-status", apiBaseUrl, seg, file?.path] as const;
  const statuses = useQueries({
    queries: rendSegs.map((seg) => ({
      queryKey: statusKey(seg),
      enabled: !!file && dur != null,
      queryFn: async (): Promise<RendStatus> => {
        const p = `${apiBaseUrl}/video-status/${seg}/${encodePath(file!.path)}`;
        const r = await fetchImpl(p);
        if (r.status === 404) return { kind: "none" };
        if (!r.ok) throw new Error(`${r.status}`);
        const b = (await r.json()) as { status: string; progress?: number; error?: string };
        if (b.status === "completed") {
          const z = await fetchImpl(`${p}/size`);
          const zb = z.ok ? ((await z.json()) as { size?: number }) : null;
          return { kind: "ready", size: zb?.size ?? null };
        }
        if (b.status === "failed") return { kind: "failed", error: b.error ?? "Processing failed" };
        return { kind: "processing", progress: b.progress ?? 0 };
      },
      refetchInterval: (q: { state: { data?: RendStatus } }) => (q.state.data?.kind === "processing" ? 2500 : false),
    })),
  });
  // On the Cloud, Generate encodes in the browser: a job would wake the container.
  const local = useBrowserRenditions(previewInBrowser && base && file ? deliveryUrl(base, "", file.path) : null, async (seg, blob) => {
    // Stored as the URL's rendition in the active bucket: every browser sees it Ready, and the URL serves it.
    const form = new FormData();
    form.append("segment", seg);
    form.append("video", blob, `rendition.${blob.type.split("/")[1]}`);
    const r = await fetchImpl(`${apiBaseUrl}/storage/${encodePath(file!.path)}/rendition`, { method: "POST", body: form });
    if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { message?: string } | null)?.message ?? "Saving the rendition failed");
    await queryClient.invalidateQueries({ queryKey: statusKey(seg) });
  });
  const [generating, setGenerating] = useState<string | null>(null);
  const generate = async (seg: string, rend: Rend) => {
    if (!base || !file) return;
    if (previewInBrowser) {
      void local.generate(seg, { width: REND[rend], so: s.so, eo: s.eo, webm: s.fmt === "webm" });
      return;
    }
    setGenerating(seg);
    // Asking for the URL is what starts the job: drop the body as soon as the answer starts.
    const ctrl = new AbortController();
    try {
      await fetch(deliveryUrl(base, seg, file.path), { signal: ctrl.signal });
    } catch {
      /* aborted or refused: the status below says which */
    } finally {
      ctrl.abort();
      setGenerating(null);
      void queryClient.invalidateQueries({ queryKey: statusKey(seg) });
    }
  };

  const rendKeys = Object.keys(REND) as Rend[];
  const selIdx = rendKeys.indexOf(s.rend);
  const mineSel = local.get(rendSegs[selIdx]);
  const current = mineSel ?? statuses[selIdx]?.data;
  const toks = videoToks(s, s.rend, dur);
  const seg = toks.join(",");
  // The stage plays the selected rendition once it exists (it is already trimmed, so its time starts at so),
  // and the source until then, which is what makes trimming instant.
  const outReady = !s.poster && current?.kind === "ready" && rendSegs[selIdx] === seg;
  const srcUrl = base && file ? deliveryUrl(base, "", file.path) : null;
  const playUrl = outReady && base && file ? deliveryUrl(base, seg, file.path) : srcUrl;
  const offset = outReady && trimmed ? s.so : 0;
  // On the Cloud the frame is drawn here from the source: extracting it would wake the container.
  const served = useTransformed(!previewInBrowser && s.poster && base && file ? deliveryUrl(base, seg, file.path) : null);
  const drawn = useBrowserPoster(previewInBrowser && s.poster ? srcUrl : null, s.tt, REND[s.rend]);
  const poster = previewInBrowser ? drawn : served;
  const frames = useFilmstrip(srcUrl, dur);

  const pc = (t: number) => (D ? (t / D) * 100 : 0);
  // Until the duration is known the selection spans the whole strip, as it will once it is.
  const endPc = D ? pc(eoEff) : 100;
  const paintHead = useCallback(
    (t: number) => {
      ph.current = t;
      const p = D ? (t / D) * 100 : 0;
      if (headRef.current) headRef.current.style.left = `${p}%`;
      if (labRef.current) {
        labRef.current.textContent = mmssc(t);
        labRef.current.style.transform = `translateX(${p < 3 ? "-6px" : p > 97 ? "calc(-100% + 6px)" : "-50%"})`;
      }
      if (curRef.current) curRef.current.textContent = mmssc(t);
    },
    [D],
  );
  const posterOn = s.poster;
  const seek = useCallback(
    (t: number) => {
      paintHead(t);
      const v = vidRef.current;
      if (v && Number.isFinite(v.duration)) v.currentTime = clamp(t - offset, 0, v.duration);
      // The poster frame is wherever the playhead is (its preview waits for the head to settle).
      if (posterOn) setS((c) => ({ ...c, tt: Math.round(t * 10) / 10 }));
    },
    [offset, paintHead, posterOn],
  );
  useEffect(() => paintHead(ph.current), [paintHead, dur]);

  // While playing: the head follows the video, and the kept range loops.
  useEffect(() => {
    if (!playing) return;
    const v = vidRef.current;
    if (!v) return;
    let raf = 0;
    const loop = () => {
      let t = v.currentTime + offset;
      if (t >= eoEff - 0.03 || v.ended) {
        v.currentTime = clamp(s.so - offset, 0, v.duration || 0);
        t = s.so;
        if (v.paused) void v.play().catch(() => setPlaying(false));
      }
      paintHead(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, offset, eoEff, s.so, paintHead]);

  const togglePlay = useCallback(() => {
    const v = vidRef.current;
    if (!v || s.poster) return;
    if (v.paused) {
      if (ph.current >= eoEff - 0.2 || ph.current < s.so) seek(s.so);
      v.play().then(() => setPlaying(true), () => setPlaying(false));
    } else {
      v.pause();
      setPlaying(false);
    }
  }, [eoEff, s.so, s.poster, seek]);

  // Whole seconds, at least one kept; an end at the video's end is no end at all.
  const setStart = (t: number) => change({ so: clamp(Math.floor(t), 0, Math.floor(eoEff) - 1) }, "so", String(t));
  const setEnd = (t: number) => {
    const e = Math.ceil(t);
    change({ eo: e >= Math.floor(D) ? null : Math.max(e, s.so + 1) }, "eo", String(t));
  };
  const setIn = () => setStart(ph.current);
  const setOut = () => setEnd(ph.current);
  // Keyboard: Space plays, I / O trim to the playhead, arrows step a second.
  const keys = useRef({ togglePlay, setIn, setOut, seek, D });
  keys.current = { togglePlay, setIn, setOut, seek, D };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable || document.querySelector("[role=dialog]")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = keys.current;
      if (!k.D) return;
      if (e.key === " ") {
        e.preventDefault();
        k.togglePlay();
      } else if (e.key === "i" || e.key === "I") k.setIn();
      else if (e.key === "o" || e.key === "O") k.setOut();
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        k.seek(clamp(ph.current + (e.key === "ArrowLeft" ? -1 : 1), 0, k.D));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Timeline drag: a handle moves one end, the kept range moves both.
  const drag = useRef<{ k: string; t0: number; so: number; eo: number } | null>(null);
  useEffect(() => () => void delete document.documentElement.dataset.tlDrag, []);
  const toT = (x: number) => {
    const r = stripRef.current!.getBoundingClientRect();
    return clamp(((x - r.left) / r.width) * D, 0, D);
  };
  const onDown = (e: React.PointerEvent) => {
    if (!D) return;
    const k = (e.target as HTMLElement).closest<HTMLElement>("[data-drag]")?.dataset.drag;
    const t = toT(e.clientX);
    if (k) {
      // A press on the label or inside the selection also places the playhead there.
      if (k === "ph" || k === "range") seek(t);
      drag.current = { k, t0: t, so: s.so, eo: eoEff };
      stripRef.current!.setPointerCapture(e.pointerId);
      // The drag's cursor holds wherever the pointer goes: closed hand to move, resize on a grip.
      document.documentElement.dataset.tlDrag = k === "so" || k === "eo" ? "resize" : "grab";
      setDragging(true);
      e.preventDefault();
      return;
    }
    seek(t);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    // The playhead's label scrubs: it moves the time, never the trim.
    if (d.k === "ph") return seek(toT(e.clientX));
    const t = Math.round(toT(e.clientX));
    const end = Math.floor(D);
    let so = s.so;
    let eo = eoEff;
    if (d.k === "so") so = Math.min(t, Math.floor(eoEff) - 1);
    else if (d.k === "eo") eo = Math.max(t, s.so + 1);
    else {
      const w = d.eo - d.so;
      so = clamp(d.so + Math.round(toT(e.clientX) - d.t0), 0, Math.max(0, end - Math.round(w)));
      eo = so + w;
    }
    so = Math.max(0, so);
    const eoN = eo >= end ? null : Math.round(eo);
    if (so !== s.so || eoN !== s.eo) setS((c) => ({ ...c, so, eo: eoN, preset: "custom" }));
    // The grips only trim: the playhead stays where it is. Moving the whole range carries it to its start.
    if (d.k === "range") seek(so);
  };
  const onUp = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    delete document.documentElement.dataset.tlDrag;
    setDragging(false);
    if (d.k !== "ph")
      analytics?.playgroundTransformApplied({ surface: "videos", op: "trim", value: `${s.so}-${s.eo ?? "end"}`, asset: "own" });
  };

  const applyPreset = (k: Exclude<VPreset, "custom">) => {
    const p = VPRE[k];
    const so = p.teaser ? clamp(4, 0, Math.max(0, Math.floor(D) - 15)) : 0;
    const eo = p.teaser ? Math.min(so + 15, Math.floor(D)) : null;
    setS((c) => ({ ...c, preset: k, rend: p.rend, so, eo: eo != null && eo >= Math.floor(D) ? null : eo }));
    analytics?.playgroundTransformApplied({ surface: "videos", op: "preset", value: k, asset: "own" });
  };

  const badge = s.poster
    ? `Poster · ${mmss(s.tt)}${poster.type ? ` · ${poster.type.split("/")[1]?.toUpperCase()}` : ""}${previewInBrowser ? " · preview" : ""}`
    : outReady
      ? `${s.rend} · ${REND[s.rend]}px`
      : `Source preview${D ? ` · ${mmss(D)}` : ""}`;

  return (
    <div className="page">
      <PageHead icon="video" title="Videos">
        <DocsBtn href={docs("media-transformations/video-transformations")} />
        <Btn icon="pick" onClick={() => setPicker(true)}>
          Pick an asset
        </Btn>
      </PageHead>
      <div className="toolbar">
        <AssetChip kind="video" file={file} loading={asset.loading} meta={D ? mmss(D) : file ? <Sk w={26} h={11} /> : undefined} onClick={() => setPicker(true)} />
        <span className="f pg-tl">Presets</span>
        <Seg<VPreset>
          label="Presets"
          options={(Object.keys(VPRE) as Exclude<VPreset, "custom">[]).map((k) => [k, VPRE[k].l] as const)}
          value={s.preset}
          onChange={(k) => k !== "custom" && applyPreset(k)}
        />
      </div>
      <div className="play">
        <div className="tray nohead">
          <div className="tb">
            <div className="ctrl">
              <div className="ch">Rendition</div>
              <Seg<Rend> className="full" label="Rendition" options={rendKeys} value={s.rend} onChange={(rend) => change({ rend }, "w", String(REND[rend]))} />
            </div>
            <div className="ctrl">
              <div className="ch">Format</div>
              <Seg<VFmt>
                className="full"
                label="Format"
                options={[
                  ["auto", "Auto"],
                  ["mp4", "MP4"],
                  ["webm", "WebM"],
                ]}
                value={s.fmt}
                onChange={(fmt) => change({ fmt }, "f", fmt)}
              />
            </div>
            <div className="ctrl">
              <div className="ch">Trim</div>
              <div className="pg-two">
                <TimeField k="Start" label="Trim start, I trims to the playhead" value={s.so} disabled={!D} onChange={setStart} />
                <TimeField k="End" label="Trim end, O trims to the playhead" value={eoEff} disabled={!D} onChange={setEnd} />
              </div>
            </div>
            <div className="ctrl">
              <div className="ch">Poster frame</div>
              <label className="pg-tg">
                Return an image
                <button
                  type="button"
                  role="switch"
                  aria-checked={s.poster}
                  className={cx("toggle", s.poster && "on")}
                  onClick={() => {
                    vidRef.current?.pause();
                    setPlaying(false);
                    change({ poster: !s.poster, ...(!s.poster && { tt: Math.round(ph.current * 10) / 10 }) }, "t", String(!s.poster));
                  }}
                />
              </label>
            </div>
          </div>
        </div>
        <div className="stack pg-stack">
          <div className="tray nohead">
            <div className="tb">
              <div className="vstage">
                {!file ? (
                  asset.loading ? (
                    <Sk w="60%" h={180} r={6} />
                  ) : (
                    <div className="pg-dark">
                      <AssetGate kind="video" state={asset} onPick={() => setPicker(true)} />
                    </div>
                  )
                ) : (
                  <>
                    <video
                      key={playUrl ?? ""}
                      ref={vidRef}
                      src={playUrl ?? undefined}
                      muted
                      playsInline
                      preload="metadata"
                      className={cx(s.poster && "pg-hide")}
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        if (!outReady) setDur(v.duration);
                        v.currentTime = clamp(ph.current - offset, 0, v.duration);
                        if (playing) void v.play().catch(() => setPlaying(false));
                      }}
                      onError={() => setPlaying(false)}
                    />
                    {s.poster &&
                      (poster.src ? (
                        <img src={poster.src} alt="Poster frame" className={cx(poster.status !== "ready" && "pg-busy")} />
                      ) : poster.status === "error" ? (
                        <div className="pg-dark pg-gate sm">
                          <I n="alert" />
                          <b>The poster failed</b>
                          <span className="pg-err mono">{poster.error}</span>
                        </div>
                      ) : (
                        <div className="pg-dark pg-proc">
                          <span className="spin" aria-hidden />
                          {poster.status === "processing" ? "Extracting the frame…" : "Loading…"}
                        </div>
                      ))}
                    <span className="pg-vbadge">
                      <Badge>{badge}</Badge>
                    </span>
                  </>
                )}
              </div>
              <div className="tl-bar">
                <Btn v="ic" aria-label={playing ? "Pause" : "Play"} title="Play (Space)" disabled={!D || s.poster} onClick={togglePlay}>
                  <I n={playing ? "pause" : "play"} />
                </Btn>
                <span className="tl-time mono num">
                  <span ref={curRef}>0:00.00</span>
                  <span className="f"> / {D ? mmss(D) : "0:00"}</span>
                </span>
                <span className="tl-kept">
                  <span className="f">Kept</span> <span className="mono num">{mmss(Math.max(0, eoEff - s.so))}</span>
                  {trimmed && (
                    <button type="button" className="tl-x" title="Reset trim" aria-label="Reset trim" onClick={() => change({ so: 0, eo: null }, "trim", "reset")}>
                      <I n="x" />
                    </button>
                  )}
                </span>
              </div>
              <div className="tl">
                <div className="tl-scroll">
                  <div
                    ref={stripRef}
                    className={cx("tl-strip", dragging && "dragging", !D && "pg-off")}
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerCancel={onUp}
                  >
                    <div className="film">
                      {frames
                        ? frames.map((f, i) => <img key={i} src={f} alt="" draggable={false} />)
                        : Array.from({ length: 12 }, (_, i) => <span key={i} className="pg-frame" />)}
                    </div>
                    <div className="tl-dim l" style={{ width: `${pc(s.so)}%` }} />
                    <div className="tl-dim r" style={{ width: `${100 - endPc}%` }} />
                    <div className="tl-sel" data-drag="range" style={{ left: `${pc(s.so)}%`, right: `${100 - endPc}%` }}>
                      <span className="hd l" data-drag="so" title="Trim start">
                        <i />
                      </span>
                      <span className="hd r" data-drag="eo" title="Trim end">
                        <i />
                      </span>
                    </div>
                    <div className="tl-head" ref={headRef}>
                      <span className="mono num" ref={labRef} data-drag="ph" title="Drag to move the playhead">
                        0:00.00
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="tray pg-rend">
            <div className="th">
              <span>Rendition</span>
              <span className="r">Size</span>
              <span className="r pg-saved">Saved</span>
              <span>Status</span>
            </div>
            <div className="tb">
              {rendKeys.map((r, i) => {
                const q = statuses[i];
                // Being encoded here (Cloud) wins over the server's answer until it is saved.
                const mine = local.get(rendSegs[i]);
                const st = mine ?? q?.data;
                const size = st?.kind === "ready" ? st.size : null;
                const saved = savedPct(file?.size, size);
                return (
                  <div
                    key={r}
                    role="button"
                    tabIndex={0}
                    className={cx("tr click", r === s.rend && "sel")}
                    onClick={() => change({ rend: r }, "w", String(REND[r]))}
                    onKeyDown={(e) => (e.key === "Enter" ? change({ rend: r }, "w", String(REND[r])) : undefined)}
                  >
                    <span>
                      {r} <span className="f">· {REND[r]}px</span>
                    </span>
                    <span className="r num">{size != null ? formatFileSize(size) : <span className="f">-</span>}</span>
                    <span className={cx("r num pg-saved", saved != null && (saved >= 0 ? "pg-good" : "pg-bad"))}>
                      {saved != null ? `${saved >= 0 ? "−" : "+"}${Math.abs(saved)}%` : <span className="f">-</span>}
                    </span>
                    <span className="pg-status">
                      {!file || dur == null || (!mine && q?.isPending) ? (
                        <Sk w={70} />
                      ) : !mine && q?.isError ? (
                        <Badge dot="var(--red)">Unavailable</Badge>
                      ) : st?.kind === "ready" ? (
                        <Badge dot="var(--green)">Ready</Badge>
                      ) : st?.kind === "processing" ? (
                        <Badge dot="var(--acc)" className="num">Processing · {String(Math.min(99, Math.round(st.progress))).padStart(2, "0")}%</Badge>
                      ) : st?.kind === "failed" ? (
                        <span title={st.error}>
                          <Badge dot="var(--red)">Failed</Badge>
                        </span>
                      ) : (
                        <Btn
                          v="sm"
                          loading={generating === rendSegs[i]}
                          onClick={(e) => {
                            e.stopPropagation();
                            void generate(rendSegs[i], r);
                          }}
                        >
                          Generate
                        </Btn>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <UrlCard
            id="pg-url-video"
            base={base}
            toks={toks}
            path={file?.path ?? null}
            emptyText={asset.loading || file ? null : "Pick a video to see its URL."}
            tab={tab}
            onTab={setTab}
            disabled={dur == null}
            snippets={(u) => videoSnippets(u, s.poster)}
            onCopied={(t) => analytics?.playgroundUrlCopied({ surface: "videos", op: t, asset: "own" })}
          />
        </div>
      </div>
      <AssetPicker kind="video" open={picker} onOpenChange={setPicker} current={file?.path ?? null} onPick={asset.pick} />
    </div>
  );
}

function videoSnippets(url: string, poster: boolean) {
  if (poster)
    return {
      next: `import Image from "next/image";\n\n<Image src="${url}" alt="" fill unoptimized />`,
      react: `<img src="${url}" alt="" loading="lazy" />`,
      html: `<img src="${url}" alt="" loading="lazy">`,
    };
  return {
    next: `<video src="${url}" controls playsInline preload="metadata" />`,
    react: `<video src="${url}" controls playsInline preload="metadata" />`,
    html: `<video src="${url}" controls playsinline preload="metadata"></video>`,
  };
}

/**
 * Twelve frames along the source, drawn in the browser from the file the
 * stage already streams (no transformation, no job). Null until they are in,
 * or when the frames can't be read (a cross-origin answer without CORS).
 */
function useFilmstrip(src: string | null, dur: number | null, n = 12) {
  const [frames, setFrames] = useState<string[] | null>(null);
  useEffect(() => {
    setFrames(null);
    if (!src || !dur) return;
    let cancelled = false;
    const v = document.createElement("video");
    v.crossOrigin = "anonymous";
    v.muted = true;
    v.preload = "auto";
    v.src = src;
    const once = (ev: string) =>
      new Promise<void>((res, rej) => {
        v.addEventListener(ev, () => res(), { once: true });
        v.addEventListener("error", () => rej(new Error("video")), { once: true });
      });
    (async () => {
      await once("loadeddata");
      const h = 64;
      const w = Math.max(1, Math.round((h * v.videoWidth) / (v.videoHeight || 1)));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const out: string[] = [];
      for (let i = 0; i < n && !cancelled; i++) {
        v.currentTime = ((i + 0.5) * dur) / n;
        await once("seeked");
        ctx.drawImage(v, 0, 0, w, h);
        out.push(canvas.toDataURL("image/jpeg", 0.6));
      }
      if (!cancelled) setFrames(out);
    })().catch(() => {
      /* tainted canvas or unreadable file: the strip stays plain */
    });
    return () => {
      cancelled = true;
      v.removeAttribute("src");
      v.load();
    };
  }, [src, dur, n]);
  return frames;
}

/** Minutes and seconds, always two digits each. */
const mmss2 = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/** A time in mm:ss, masked as it is typed (use-mask-input), committed on blur or Enter. 00:90 reads as 1:30. */
function TimeField({ k, label, value, disabled, onChange }: { k: string; label: string; value: number; disabled: boolean; onChange: (t: number) => void }) {
  // Uncontrolled: Inputmask owns the input's value, so it is written through the element.
  const mask = useMaskInput({ mask: "99:99", options: { placeholder: "0" } });
  const el = useRef<HTMLInputElement | null>(null);
  const ref = useCallback(
    (node: HTMLInputElement | null) => {
      el.current = node;
      mask(node);
    },
    [mask],
  );
  const show = useCallback(() => {
    if (el.current) el.current.value = disabled ? "" : mmss2(value);
  }, [value, disabled]);
  useEffect(show, [show]);
  const commit = () => {
    const [m, sec] = (el.current?.value ?? "").split(":").map(Number);
    const t = m * 60 + sec;
    // Back to the real value first: the setter may clamp it, or change nothing at all.
    show();
    if (Number.isFinite(t) && t !== Math.floor(value)) onChange(t);
  };
  return (
    <label className="input pg-num">
      <span className="k">{k}</span>
      <input
        ref={ref}
        className="v31-bare num mono"
        inputMode="numeric"
        aria-label={label}
        title={label}
        disabled={disabled}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
    </label>
  );
}
