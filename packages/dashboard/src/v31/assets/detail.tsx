"use client";

/**
 * The asset detail (H04, detail() in the prototype): preview, download and
 * the Deliver / Transform / Info tabs. A column on desktop, a panel on
 * tablet, a bottom sheet on phones (the shell's detail slot decides).
 * Videos also list their renditions, read from the video job queue.
 */
import { encodePath, getMediaType, useOpeninary } from "@openinary/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Skeleton } from "skullet/react";

import { useDashboard } from "../../adapter";
import { useDeliveryBase } from "../../hooks/use-delivery-base";
import { ROUTES } from "../nav";
import { type CodeTab, deliveryUrl, docs, imageSnippets, UrlCard, useCopy, videoSnippets } from "../playgrounds/common";
import { Menu, MenuItem, MenuSep } from "../overlays";
import { Btn, CopyIcon, I, Seg, Sk, Tag, TypeBadge } from "../primitives";
import { useSheetClose } from "../sheet";
import { useViewport } from "../viewport";
import { type Entry, parentOf, useAssetActions } from "./actions";
import { ConfirmModal, MoveModal, NameModal } from "./dialogs";
import { extOf, fmtDate, fmtDuration, fmtSize, mimeOf, renditionLabel } from "./format";
import { Thumb } from "./thumb";

type Tab = "deliver" | "transform" | "info";
const TABS: Tab[] = ["deliver", "transform", "info"];

/* Drawn under the skeletons while the real data loads. Never shown. */
const SAMPLE_META = { size: 1_240_000, createdAt: "2026-11-12T10:00:00Z" } as { size?: number; createdAt?: string; updatedAt?: string };
const SAMPLE_JOBS: Job[] = [1, 2].map((i) => ({
  id: `sample-${i}`,
  params_json: JSON.stringify({ height: 720, format: "mp4" }),
  status: "completed",
  progress: 100,
  error: null,
  created_at: 0,
  started_at: Date.parse("2026-11-12T10:00:00Z"),
  completed_at: Date.parse("2026-11-12T10:00:12Z"),
}));

interface Job {
  id: string;
  params_json: string;
  status: "pending" | "processing" | "completed" | "error" | "cancelled";
  progress: number;
  error: string | null;
  created_at: number;
  started_at: number | null;
  completed_at: number | null;
  /** Cloud: a Videos playground rendition encoded in the browser, no job behind it. */
  source?: "browser";
  size?: number;
}

export function AssetDetail({ path, onClose }: { path: string; onClose: () => void }) {
  const vp = useViewport();
  const closeSheet = useSheetClose();
  const { useSearchParam } = useDashboard();
  const [, setAsset] = useSearchParam("asset");
  const { apiBaseUrl, fetch, readOnly } = useOpeninary();
  const act = useAssetActions();
  const [tab, setTab] = useState<Tab>("deliver");
  // The content slides in from the side the pill moves toward.
  const [dir, setDir] = useState<"l" | "r" | null>(null);
  const tabScroll = useTabScroll(tab);
  const pick = (t: Tab) => {
    setDir(TABS.indexOf(t) > TABS.indexOf(tab) ? "r" : "l");
    tabScroll.leaving();
    setTab(t);
  };
  const [codeTab, setCodeTab] = useState<CodeTab>("url");
  const base = useDeliveryBase();
  const [dialog, setDialog] = useState<null | "rename" | "move" | "delete">(null);

  const name = path.split("/").pop() ?? path;
  const type = getMediaType(name) ?? "image";
  const entry: Entry = { path, name, kind: "file" };
  const url = act.urlOf(path);
  // Read from the original only once Info is open: it is the one tab that needs the whole file's header.
  const [infoSeen, setInfoSeen] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset per asset, still read if Info is open
  useEffect(() => {
    setInfoSeen(tab === "info");
    setDialog(null);
  }, [path]);
  useEffect(() => {
    if (tab === "info") setInfoSeen(true);
  }, [tab]);
  const media = useMediaInfo(infoSeen ? url : null, type);

  const meta = useQuery({
    queryKey: ["openinary", "storage-tree", apiBaseUrl, "meta", path],
    queryFn: async () => {
      const res = await fetch(`${apiBaseUrl}/storage/${encodePath(path)}/metadata`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as { size?: number; createdAt?: string; updatedAt?: string };
    },
  });
  // A link to a file that is gone (deleted, or another bucket's).
  useEffect(() => {
    if (meta.data === null) onClose();
  }, [meta.data, onClose]);

  const close = () => (closeSheet ? closeSheet() : onClose());
  const Root = vp === "desktop" ? "aside" : "div";
  const onScroll = useScrollingFlag();
  // While the metadata loads, sample values stand in under the skeletons.
  const m = meta.isLoading ? SAMPLE_META : meta.data;
  const sub = [type === "video" ? "Video" : "Image", m?.size != null ? fmtSize(m.size) : null, extOf(name).toUpperCase()]
    .filter(Boolean)
    .join(" / ");

  return (
    <Root className={vp === "desktop" ? "detail as-detail" : "detail sbody as-detail"} aria-label={`Details of ${name}`} onScroll={onScroll} ref={tabScroll.root}>
      <div className="dh">
        <b>Preview</b>
        <Btn v="ic" style={{ marginLeft: "auto" }} aria-label="Close" onClick={close}>
          <I n="x" />
        </Btn>
      </div>
      <div className="tray nohead">
        <div className="tb stage as-stage">
          {type === "video" && url ? (
            // biome-ignore lint/a11y/useMediaCaption: user media, no captions to offer
            <video key={path} src={url} poster={act.thumbOf(path, "video")} controls preload="none" playsInline />
          ) : (
            <Thumb key={path} src={act.thumbOf(path, type)} type={type} big />
          )}
        </div>
      </div>
      <div className="as-title">
        <div key={path} className="as-dname" title={name}>
          {name}
        </div>
        <Skeleton loading={meta.isLoading} id="asset-sub" label="Loading file details">
          <div className="mono f as-sub">{sub}</div>
        </Skeleton>
      </div>
      <div className="as-acts">
        <Btn icon="download" style={{ flex: 1, justifyContent: "center" }} onClick={() => act.downloadFile(path, name)}>
          Download
        </Btn>
        <Menu
          title={name}
          width={220}
          trigger={
            <Btn v="ic" aria-label="More actions">
              <I n="moreh" />
            </Btn>
          }
        >
          <MenuItem icon="copy" disabled={!url} onSelect={() => act.copyUrls([path])}>
            Copy URL
          </MenuItem>
          <MenuItem icon="hash" onSelect={() => act.copy(path, "ID")}>
            Copy ID
          </MenuItem>
          {url && (
            <MenuItem icon="ext" href={url} external>
              Open original
            </MenuItem>
          )}
          {!readOnly && (
            <>
              <MenuSep />
              <MenuItem icon="pick" onSelect={() => setDialog("rename")}>
                Rename
              </MenuItem>
              <MenuItem icon="folder" onSelect={() => setDialog("move")}>
                Move to folder…
              </MenuItem>
              <MenuSep />
              <MenuItem icon="trash" danger onSelect={() => setDialog("delete")}>
                Delete
              </MenuItem>
            </>
          )}
        </Menu>
      </div>
      <Seg
        className="full as-tabs"
        label="Detail tabs"
        value={tab}
        onChange={pick}
        options={[
          ["deliver", "Deliver"],
          ["transform", "Transform"],
          ["info", "Info"],
        ]}
      />
      <div key={tab} ref={tabScroll.content} className="as-tab" data-dir={dir ?? undefined}>
        {tab === "deliver" ? (
          <>
            <Section title="Delivery URL">
              <UrlCard
                id="asset-url"
                base={base}
                toks={[]}
                path={path}
                tab={codeTab}
                onTab={setCodeTab}
                snippets={(u) => (type === "video" ? videoSnippets(u, false) : imageSnippets(u, media.data ? { w: media.data.w, h: media.data.h } : null))}
              />
              <p className="f as-note">
                The original, as uploaded. Add a transformation after <span className="mono">/t/</span> to resize, crop or convert it. The Transform tab has ready ones.
              </p>
            </Section>
            {type === "video" && (
              <Section title="Renditions">
                <Renditions path={path} />
              </Section>
            )}
          </>
        ) : tab === "transform" ? (
          <>
            <Section title="Ready-made URLs">
              <Recipes base={base} path={path} type={type} />
            </Section>
            <Section title="Playground">
              <Playground path={path} type={type} />
            </Section>
          </>
        ) : (
          <Skeleton loading={meta.isLoading} id="asset-info" label="Loading file details">
            <div className="tray nohead as-info">
              <div className="tb">
                <InfoGroup title="File">
                  <dt>Type</dt>
                  <dd>
                    <TypeBadge type={type === "video" ? "Video" : "Image"} />
                  </dd>
                  <dt>Format</dt>
                  <dd>
                    <span className="mono">{extOf(name).toUpperCase()}</span> <span className="mono f">{mimeOf(name)}</span>
                  </dd>
                  <dt>Size</dt>
                  <dd>{fmtSize(m?.size) || "Unknown"}</dd>
                  <dt>Uploaded</dt>
                  <dd>{fmtDate(m?.createdAt) || "Unknown"}</dd>
                  {m?.updatedAt && m.updatedAt !== m.createdAt && (
                    <>
                      <dt>Modified</dt>
                      <dd>{fmtDate(m.updatedAt)}</dd>
                    </>
                  )}
                </InfoGroup>
                <InfoGroup title={type === "video" ? "Video" : "Image"}>
                  <dt>Dimensions</dt>
                  <dd>{media.data ? `${media.data.w} × ${media.data.h} px` : <MediaPending state={media} w={96} />}</dd>
                  <dt>Aspect ratio</dt>
                  <dd>{media.data ? `${ratio(media.data.w, media.data.h)}, ${orientation(media.data.w, media.data.h).toLowerCase()}` : <MediaPending state={media} w={88} />}</dd>
                  {type === "image" ? (
                    <>
                      <dt>Megapixels</dt>
                      <dd>{media.data ? `${((media.data.w * media.data.h) / 1e6).toFixed(1)} MP` : <MediaPending state={media} w={44} />}</dd>
                    </>
                  ) : (
                    <>
                      <dt>Duration</dt>
                      <dd>{media.data?.dur != null ? fmtClock(media.data.dur) : <MediaPending state={media} w={40} />}</dd>
                      <dt>Bitrate</dt>
                      <dd>{media.data?.dur && m?.size != null ? `${((m.size * 8) / media.data.dur / 1e6).toFixed(1)} Mbps` : <MediaPending state={media} w={60} />}</dd>
                    </>
                  )}
                </InfoGroup>
                <InfoGroup title="Location">
                  <dt>Folder</dt>
                  <dd className="mono as-path">{parentOf(path) ? `/${parentOf(path)}` : "/ (root)"}</dd>
                  <dt>Path</dt>
                  <dd className="mono as-path" title={path}>
                    <span>/{path}</span>
                    <button type="button" className="as-copy" aria-label="Copy path" onClick={() => act.copy(path, "ID")}>
                      <I n="copy" s="xs" />
                    </button>
                  </dd>
                </InfoGroup>
              </div>
            </div>
          </Skeleton>
        )}
      </div>

      {!readOnly && (
        <>
          <NameModal
            open={dialog === "rename"}
            onOpenChange={(o) => !o && setDialog(null)}
            title={`Rename ${name}`}
            initial={name}
            keepExtension
            confirm="Rename"
            onSubmit={async (n) => {
              const next = await act.rename(entry, n);
              if (!next) return "Couldn't rename it. Try another name.";
              setAsset(next);
              return null;
            }}
          />
          <MoveModal
            open={dialog === "move"}
            onOpenChange={(o) => !o && setDialog(null)}
            entries={[entry]}
            from={parentOf(path)}
            onMove={async (dest) => {
              const ok = await act.move([entry], dest);
              if (ok) setAsset(dest ? `${dest}/${name}` : name);
              return ok;
            }}
          />
          <ConfirmModal
            open={dialog === "delete"}
            onOpenChange={(o) => !o && setDialog(null)}
            title={`Delete ${name}?`}
            desc="The file and its renditions are removed from the bucket."
            confirm="Delete"
            onConfirm={async () => {
              if (await act.remove([entry])) onClose();
            }}
          />
        </>
      )}
    </Root>
  );
}

function Playground({ path, type }: { path: string; type: "image" | "video" }) {
  const { Link } = useDashboard();
  const video = type === "video";
  return (
    <div className="card as-card">
      <p className="q as-card-p">
        {video ? "Trim, resize and convert this video, then copy its URL." : "Resize, crop and convert this image, then copy its URL."}
      </p>
      <div className="as-card-acts">
        <Link className="btn" href={`${video ? ROUTES.videos : ROUTES.images}?asset=${encodeURIComponent(path)}`}>
          <I n={video ? "video" : "image"} />
          {video ? "Open in Videos" : "Open in Images"}
        </Link>
        <a className="btn" href={docs(video ? "media-transformations/video-transformations" : "media-transformations/image-transformations")} target="_blank" rel="noreferrer">
          <I n="ext" />
          All parameters
        </a>
      </div>
    </div>
  );
}

const STATUS: Record<Job["status"], [string, string]> = {
  pending: ["Queued", "grey"],
  processing: ["Processing", "blue"],
  completed: ["Ready", "green"],
  error: ["Failed", "red"],
  cancelled: ["Cancelled", "grey"],
};

/** The video's renditions: one per transform its URLs asked for, as the job queue ran them. */
function Renditions({ path }: { path: string }) {
  const { apiBaseUrl, fetch } = useOpeninary();
  const q = useQuery({
    queryKey: ["openinary", "video-jobs", apiBaseUrl, path],
    queryFn: async () => {
      const res = await fetch(`${apiBaseUrl}/queue/jobs?path=${encodeURIComponent(path)}&limit=50`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return ((await res.json()) as { jobs: Job[] }).jobs;
    },
    refetchInterval: (query) =>
      query.state.data?.some((j) => j.status === "pending" || j.status === "processing") ? 2000 : false,
  });
  const [now, setNow] = useState(() => Date.now());
  const live = q.data?.some((j) => j.status === "processing");
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [live]);

  return (
    <div className="tray nohead as-list">
      <div className="tb">
        {q.error ? (
          <div className="empty">
            Couldn't load the renditions.{" "}
            <button type="button" className="q" style={{ textDecoration: "underline" }} onClick={() => q.refetch()}>
              Try again
            </button>
          </div>
        ) : q.data && !q.data.length ? (
          <div className="empty">None yet. A rendition is made the first time its URL is requested.</div>
        ) : (
          <Skeleton loading={!q.data} id="asset-renditions" label="Loading renditions">
          {(q.data ?? SAMPLE_JOBS).map((j) => {
            const [label, color] = STATUS[j.status] ?? ["Unknown", "grey"];
            const end = j.completed_at ?? (j.status === "processing" ? now : null);
            return (
              <div key={j.id} className="tr" title={j.error ?? undefined}>
                <span className="as-rc">
                  <span className="as-rc-t trunc">{renditionLabel(j.params_json)}</span>
                  {j.source === "browser" ? (
                    <span className="f" title={fmtDate(j.created_at)}>
                      {ago(j.created_at, now)}, made in the playground{j.size != null ? `, ${fmtSize(j.size)}` : ""}
                    </span>
                  ) : (
                    <span className="f" title={j.started_at ? fmtDate(j.started_at) : undefined}>
                      {j.started_at ? ago(j.started_at, now) : "Not started"}
                      {j.started_at && end ? `, took ${fmtDuration(end - j.started_at)}` : ""}
                    </span>
                  )}
                </span>
                <Tag c={color}>
                  {label}
                  {j.status === "processing" && j.progress > 0 ? ` ${Math.round(j.progress)}%` : ""}
                </Tag>
              </div>
            );
          })}
          </Skeleton>
        )}
      </div>
    </div>
  );
}

function ago(t: number, now: number) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return fmtDate(t).split(" ").slice(0, 2).join(" ");
}

/** Common transformations of this file, as URLs to copy or open. Opening one is what makes it. */
const RECIPES: Record<"image" | "video", [string, string, string][]> = {
  image: [
    ["Thumbnail", "400 × 400, cropped to fill", "w_400,h_400,c_fill"],
    ["Web", "1200 px wide, WebP", "w_1200,f_webp"],
    ["Retina", "600 px shown, 1200 px sharp", "w_600,dpr_2"],
    ["AVIF", "Smallest file, modern browsers", "f_avif"],
    ["Black and white", "Grayscale", "e_grayscale"],
    ["Placeholder", "Tiny and blurred", "w_40,e_blur:200,q_40"],
  ],
  video: [
    ["Mobile", "360p, 640 px wide", "w_640"],
    ["HD", "720p, 1280 px wide", "w_1280"],
    ["WebM", "720p in WebM", "w_1280,f_webm"],
    ["Teaser", "First 5 seconds, 360p", "so_0,eo_5,w_640"],
    ["Poster", "Frame at 1 s, as WebP", "t_true,tt_1,f_webp"],
  ],
};

function Recipes({ base, path, type }: { base: string | null; path: string; type: "image" | "video" }) {
  const { copied, copy } = useCopy();
  return (
    <div className="tray nohead as-list">
      <div className="tb">
        {RECIPES[type].map(([label, desc, seg]) => {
          const u = base ? deliveryUrl(base, seg, path) : null;
          return (
            <div key={seg} className="tr">
              <span className="as-rc">
                <span className="as-rc-t">
                  <b>{label}</b> <span className="f">{desc}</span>
                </span>
                <span className="mono as-seg">{seg}</span>
              </span>
              <span className="as-rc-acts">
                <Btn v="ic" aria-label={`Copy the ${label} URL`} title="Copy URL" disabled={!u} onClick={() => u && copy(u, seg)}>
                  <CopyIcon done={copied === seg} s="xs" />
                </Btn>
                {u && (
                  <a className="btn ic" href={u} target="_blank" rel="noreferrer" aria-label={`Open the ${label} URL`} title="Open">
                    <I n="ext" s="xs" />
                  </a>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type MediaInfo = { status: "idle" | "loading" | "error"; data: null } | { status: "ready"; data: { w: number; h: number; dur: number | null } };

/** Width, height (and duration) of the original, read by the browser: a video's header only, an image whole. */
function useMediaInfo(url: string | null, type: "image" | "video"): MediaInfo {
  const [state, setState] = useState<MediaInfo>({ status: "idle", data: null });
  useEffect(() => {
    if (!url) return setState({ status: "idle", data: null });
    setState({ status: "loading", data: null });
    let gone = false;
    const done = (w: number, h: number, dur: number | null) => !gone && setState({ status: "ready", data: { w, h, dur } });
    const fail = () => !gone && setState({ status: "error", data: null });
    if (type === "video") {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => done(v.videoWidth, v.videoHeight, Number.isFinite(v.duration) ? v.duration : null);
      v.onerror = fail;
      v.src = url;
      return () => {
        gone = true;
        v.removeAttribute("src");
        v.load();
      };
    }
    const img = new Image();
    img.onload = () => done(img.naturalWidth, img.naturalHeight, null);
    img.onerror = fail;
    img.src = url;
    return () => {
      gone = true;
      img.src = "";
    };
  }, [url, type]);
  return state;
}

/** A value the browser is still reading off the file: a skeleton bar, "Unknown" if it can't. */
/**
 * Keeps the panel's scroll still across a tab switch. A shorter tab would clamp the scroll at once and
 * jump everything up: the new tab is held at the old one's height for a moment, the panel scrolls up to
 * where it really ends, smoothly, then lets go. A taller tab keeps the scroll as it was, so the tabs just
 * clicked stay under the pointer.
 */
function useTabScroll(tab: Tab) {
  const root = useRef<HTMLDivElement>(null); // an <aside> on desktop; typed for both Root tags
  const content = useRef<HTMLDivElement>(null);
  const from = useRef<{ top: number; height: number } | null>(null);
  const release = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    const el = root.current, box = content.current, was = from.current;
    from.current = null;
    if (!el || !box || !was || !was.top) return;
    const end = el.scrollTop; // where the new tab, at its own height, lets the scroll be
    if (end >= was.top) return;
    box.style.minHeight = `${was.height}px`;
    el.scrollTop = was.top; // before paint: nothing moved
    // The instant restore above fires a scrollend of its own: let go only once the scroll has arrived.
    const settle = () => Math.abs(el.scrollTop - end) <= 1 && done();
    const done = () => {
      box.style.minHeight = "";
      el.removeEventListener("scrollend", settle);
      clearTimeout(timer);
      release.current = undefined;
    };
    const timer = setTimeout(done, 800);
    el.addEventListener("scrollend", settle);
    release.current = done;
    el.scrollTo({ top: end, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [tab]);
  useEffect(() => () => release.current?.(), []);
  return {
    root,
    content,
    /** Called just before the tab changes: where the scroll and the outgoing tab are. */
    leaving() {
      release.current?.();
      const el = root.current, box = content.current;
      if (el && box) from.current = { top: el.scrollTop, height: box.offsetHeight };
    },
  };
}

/** Flags the element data-scrolling while it scrolls and for a moment after: its scrollbar shows only then. */
function useScrollingFlag() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (e: React.UIEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.dataset.scrolling = "";
    clearTimeout(timer.current);
    timer.current = setTimeout(() => delete el.dataset.scrolling, 700);
  };
}

function MediaPending({ state, w }: { state: MediaInfo; w: number }) {
  return state.status === "loading" || state.status === "idle" ? <Sk w={w} h={9} /> : <span className="f">Unknown</span>;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** "16:9", or "1.85:1" when the exact ratio is no common one. */
function ratio(w: number, h: number) {
  if (!w || !h) return "Unknown";
  const g = gcd(w, h);
  return w / g <= 32 && h / g <= 32 ? `${w / g}:${h / g}` : `${(w / h).toFixed(2)}:1`;
}
const orientation = (w: number, h: number) => (w === h ? "Square" : w > h ? "Landscape" : "Portrait");
const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}.${String(Math.floor((s % 1) * 10))}`;

/** A labelled block of a tab. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="as-sec">
      <h3 className="as-sec-h">{title}</h3>
      {children}
    </section>
  );
}

/** One titled group of the Info tab's key / value list. */
function InfoGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="as-ig">
      <div className="as-ig-h">{title}</div>
      <dl className="kv">{children}</dl>
    </div>
  );
}
