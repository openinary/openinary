"use client";

/**
 * What the four Build pages share: the page head, the one-line copy field, the
 * URL / code card, the asset picker, and fetching a transformed file (with the
 * 202 "still processing" answer the Cloud gives a new derivative).
 */
import { dashboardThumbSegment } from "@openinary/core/url/dashboard-thumbs";
import { DOCS_SITE_URL } from "@openinary/site";
import { encodePath, formatFileSize, type StorageFile, useHideThumbnails, useStorageLevel } from "@openinary/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

import { useDashboard } from "../../adapter";
import { useDeliveryBase } from "../../hooks/use-delivery-base";
import { Modal } from "../overlays";
import { Btn, CopyIcon, cx, I, Seg } from "../primitives";
import { useViewport } from "../viewport";
import { PickList, PickRow } from "../assets/pick-list";

export type PgKind = "image" | "video";

export const docs = (path: string) => `${DOCS_SITE_URL}/${path}`;

/** Cloud hosts buckets, self-hosted has storage: the one fact the adapter already tells apart. */
export function useIsCloud() {
  return useDashboard().storageNoun === "bucket";
}

export function PageHead({ icon, title, children }: { icon: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="ph">
      <h1>
        <I n={icon} />
        {title}
      </h1>
      <div className="acts">{children}</div>
    </div>
  );
}

/** Docs link of a page head: icon only on phones, like every secondary head button. */
export function DocsBtn({ href }: { href: string }) {
  const mobile = useViewport() === "mobile";
  return (
    <a
      className={cx("btn", mobile && "ic")}
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={mobile ? "Docs" : undefined}
      title={mobile ? "Docs" : undefined}
    >
      <I n="docs" />
      {!mobile && "Docs"}
    </a>
  );
}

export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback(async (text: string, key = "copy") => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
      return false;
    }
    setCopied(key);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 1500);
    return true;
  }, []);
  return { copied, copy };
}

/**
 * A copy button and one line of text (a prompt, a command): the whole text is
 * copied. While `text` is null it is drawn as a skeleton over `sample`.
 */
export function AgentLine({ text, sample, mono, pri, onCopied }: { text: string | null; sample?: string; mono?: boolean; pri?: boolean; onCopied?: () => void }) {
  const { copied, copy } = useCopy();
  const shown = text ?? sample ?? "";
  const parts = !mono && shown ? shown.replace(/\s+/g, " ").split(/(https?:\/\/\S+)/) : null;
  return (
    <Skeleton loading={!text} id="pg-agent-line" label="Loading the prompt">
    <div className="input pg-line">
      <Btn
        v={cx("sm", pri && "pri")}
        disabled={!text}
        onClick={async () => {
          if (text && (await copy(text))) onCopied?.();
        }}
      >
        <CopyIcon done={!!copied} />
        Copy
      </Btn>
      <span className={cx("trunc", mono && "mono")} title={text ?? undefined}>
          {parts
            ? parts.map((p, i) =>
                i % 2 ? (
                  <span key={i} className="pg-acc">
                    {p}
                  </span>
                ) : (
                  p
                ),
              )
            : shown}
      </span>
    </div>
    </Skeleton>
  );
}

const TOK_COLORS = ["pg-t0", "pg-t1", "pg-t2", "pg-t3", "pg-t4"];

export type CodeTab = "url" | "next" | "react" | "html";

/**
 * The delivery URL with its transformation in colour, and the same URL as
 * Next.js, React and HTML markup. `snippets` gets the URL and returns each tab.
 */
const SAMPLE_BASE = "https://cdn.example.com";
const SAMPLE_PATH = "folder/sample-file-name.jpg";

export function UrlCard({
  id,
  base,
  toks,
  path,
  tab,
  onTab,
  snippets,
  onCopied,
  disabled,
  emptyText,
}: {
  /** Remembers the skeleton's shape (one per playground). */
  id: string;
  base: string | null;
  toks: string[];
  path: string | null;
  /** Shown instead of the skeleton once there is nothing to load. */
  emptyText?: string | null;
  tab: CodeTab;
  onTab: (t: CodeTab) => void;
  snippets: (url: string) => Record<Exclude<CodeTab, "url">, string>;
  onCopied?: (tab: CodeTab) => void;
  disabled?: boolean;
}) {
  const { copied, copy } = useCopy();
  const ready = base && path && !disabled;
  const url = ready ? `${base}/t/${toks.length ? `${toks.join(",")}/` : ""}${encodePath(path)}` : null;
  const text = url ? (tab === "url" ? url : snippets(url)[tab]) : null;
  const loading = !ready && !emptyText;
  const show = loading ? { base: SAMPLE_BASE, path: SAMPLE_PATH } : { base, path };
  const sampleUrl = `${SAMPLE_BASE}/t/${toks.length ? `${toks.join(",")}/` : ""}${SAMPLE_PATH}`;
  return (
    <div className="tray">
      <div className="th pg-ch">
        <Seg<CodeTab>
          label="Show as"
          options={[
            ["url", "URL"],
            ["next", "Next.js"],
            ["react", "React"],
            ["html", "HTML"],
          ]}
          value={tab}
          onChange={onTab}
        />
        <span className="pg-ch-acts">
          {url ? (
            <a className="btn sm" href={url} target="_blank" rel="noreferrer">
              <I n="ext" />
              Open
            </a>
          ) : (
            <Btn v="sm" icon="ext" disabled>
              Open
            </Btn>
          )}
          <Btn
            v="sm"
            disabled={!text}
            onClick={async () => {
              if (text && (await copy(text))) onCopied?.(tab);
            }}
          >
            <CopyIcon done={!!copied} />
            Copy
          </Btn>
        </span>
      </div>
      <div className="tb">
        <Skeleton loading={loading} id={id} label="Loading the URL">
        <pre className="mono pg-pre">
          {!ready && !loading ? (
            <span className="f">{emptyText}</span>
          ) : tab === "url" ? (
            <>
              <span className="f">{show.base}/t/</span>
              {toks.map((t, i) => (
                <span key={i}>
                  {i > 0 && ","}
                  <span className={cx("seg-tok", TOK_COLORS[i % 5])}>{t}</span>
                </span>
              ))}
              <span>
                {toks.length ? "/" : ""}
                {show.path}
              </span>
            </>
          ) : (
            (text ?? snippets(sampleUrl)[tab])
          )}
        </pre>
        </Skeleton>
      </div>
    </div>
  );
}

/** A file's delivery URL with a transformation ("" for the original). */
export function deliveryUrl(base: string, seg: string, path: string) {
  return `${base}/t/${seg ? `${seg}/` : ""}${encodePath(path)}`;
}

export function thumbUrl(base: string | null, f: StorageFile) {
  return base ? deliveryUrl(base, dashboardThumbSegment(f.type, "square"), f.path) : "";
}

/** A small preview of a file, its type icon when the thumbnail isn't there. */
export function Thumb({ file, size = 18 }: { file: StorageFile; size?: number }) {
  const base = useDeliveryBase();
  const [bad, setBad] = useState(false);
  const [hidden] = useHideThumbnails();
  useEffect(() => setBad(false), [file.path]);
  const style = { width: size, height: size, borderRadius: Math.round(size / 4.5) };
  if (bad || !base || hidden)
    return (
      <span className="ficon" style={style}>
        <I n={file.type === "video" ? "film" : "image"} s="xs" />
      </span>
    );
  return <img className="thumb" src={thumbUrl(base, file)} alt="" style={style} onError={() => setBad(true)} />;
}

const basename = (p: string) => p.split("/").pop() ?? p;
const dirname = (p: string) => p.split("/").slice(0, -1).join("/");

/**
 * The asset a playground works on: ?asset={path} once one is picked, else the
 * first file of its kind at the root of storage.
 */
export function usePlaygroundAsset(kind: PgKind) {
  const { useSearchParam } = useDashboard();
  const [param, setParam] = useSearchParam("asset");
  const root = useStorageLevel("");
  const level = useStorageLevel(param ? dirname(param) : "");
  const fromParam = param ? level.data?.files.find((f) => f.path === param && f.type === kind) : undefined;
  const fallback = root.data?.files.find((f) => f.type === kind);
  const file = fromParam ?? (!param || level.data ? fallback : undefined);
  const loading = root.isPending || (!!param && level.isPending);
  const error = !file && (root.isError || (!!param && level.isError));
  return {
    file: file ?? null,
    loading,
    error,
    retry: () => {
      void root.refetch();
      if (param) void level.refetch();
    },
    /** Nothing at all in storage: the empty state offers an upload, not the picker. */
    storageEmpty: !!root.data && root.data.files.length === 0 && root.data.folders.length === 0,
    pick: (f: StorageFile) => void setParam(f.path),
  };
}

/** The toolbar chip naming the asset; opens the picker. */
export function AssetChip({
  kind,
  file,
  meta,
  loading,
  onClick,
}: {
  kind: PgKind;
  file: StorageFile | null;
  meta?: React.ReactNode;
  loading?: boolean;
  onClick: () => void;
}) {
  return (
    // skullet wraps the chip in blocks: a block-level chip, so no line box adds height round it.
    <Skeleton loading={!!loading} id={`pg-asset-${kind}`} label="Loading your files" className="pg-assetwrap" style={{ minWidth: 0 }}>
      <button type="button" className="chip pg-asset" style={{ display: "flex" }} onClick={onClick} title={file?.path}>
        {loading ? <span className="ficon" style={{ width: 18, height: 18, borderRadius: 4 }} /> : file ? <Thumb file={file} /> : <I n="pick" />}
        <span className="trunc">{loading ? "sample-file-name.jpg" : file ? basename(file.path) : "Pick an asset"}</span>
        {!loading && meta && <span className="f nowrap">· {meta}</span>}
        <I n="down" />
      </button>
    </Skeleton>
  );
}

const SAMPLE_PICKS: StorageFile[] = ["holiday-photo.jpg", "team.png", "product-shot-front.webp", "hero.jpg", "screenshot-2026.png"].map((name) => ({
  id: name,
  name,
  path: name,
  type: "image",
  size: 245_000,
}));

/** Browse storage folder by folder and pick a file of one kind. */
export function AssetPicker({
  kind,
  open,
  onOpenChange,
  current,
  onPick,
}: {
  kind: PgKind;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  current: string | null;
  onPick: (f: StorageFile) => void;
}) {
  const [path, setPath] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    if (open) {
      setPath(current ? dirname(current) : "");
      setQ("");
    }
  }, [open, current]);
  const level = useStorageLevel(path);
  const base = useDeliveryBase();
  const noun = kind === "image" ? "images" : "videos";
  const needle = q.trim().toLowerCase();
  const loading = level.isPending;
  const folders = (level.data?.folders ?? []).filter((f) => f.name.toLowerCase().includes(needle));
  const files = loading ? SAMPLE_PICKS : (level.data?.files ?? []).filter((f) => f.type === kind && f.name.toLowerCase().includes(needle));
  const crumbs = path ? path.split("/") : [];

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={kind === "image" ? "Pick an image" : "Pick a video"} width={520}>
      <div className="pg-crumbs">
        <button type="button" className={cx(!path && "on")} onClick={() => setPath("")}>
          <I n="db" s="xs" />
          All files
        </button>
        {crumbs.map((c, i) => (
          <span key={i} className="pg-crumb">
            <I n="right" s="xs" />
            <button type="button" className={cx(i === crumbs.length - 1 && "on")} onClick={() => setPath(crumbs.slice(0, i + 1).join("/"))}>
              {c}
            </button>
          </span>
        ))}
      </div>
      <label className="searchf pg-search">
        <I n="search" s="s" />
        <input className="v31-bare" placeholder="Filter this folder…" aria-label="Filter this folder" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <Skeleton loading={loading} id={`pg-picker-${kind}:${path}`} label="Loading this folder">
      <PickList label={kind === "image" ? "Images" : "Videos"}>
          {level.isError ? (
            <div className="pg-empty">
              <I n="alert" />
              <span>Couldn't load this folder.</span>
              <Btn v="sm" icon="refresh" onClick={() => void level.refetch()}>
                Try again
              </Btn>
            </div>
          ) : folders.length + files.length === 0 ? (
            <div className="pg-empty">
              <span>{needle ? `Nothing here matches "${q.trim()}".` : `No ${noun} in this folder.`}</span>
            </div>
          ) : (
            <>
              {folders.map((f) => (
                <PickRow key={f.path} lead={{ folder: true }} trail={<I n="right" s="s" className="f" />} onClick={() => { setPath(f.path); setQ(""); }}>
                  {f.name}
                </PickRow>
              ))}
              {files.map((f) => (
                <PickRow
                  key={f.path}
                  lead={{ src: loading ? "" : thumbUrl(base, f), type: f.type === "video" ? "video" : "image" }}
                  trail={<span className="f num pg-sz">{f.size != null ? formatFileSize(f.size) : ""}</span>}
                  selected={f.path === current}
                  onClick={() => {
                    onPick(f);
                    onOpenChange(false);
                  }}
                >
                  {f.name}
                </PickRow>
              ))}
            </>
          )}
      </PickList>
      </Skeleton>
    </Modal>
  );
}

/** What a playground shows before it has an asset: loading, a load error, or nothing to play with. */
export function AssetGate({
  kind,
  state,
  onPick,
}: {
  kind: PgKind;
  state: ReturnType<typeof usePlaygroundAsset>;
  onPick: () => void;
}) {
  const { Link } = useDashboard();
  if (state.error)
    return (
      <div className="pg-gate">
        <I n="alert" s="l" />
        <b>Couldn't load your files</b>
        <span className="q">Check that the API is reachable, then try again.</span>
        <Btn icon="refresh" onClick={state.retry}>
          Try again
        </Btn>
      </div>
    );
  const noun = kind === "image" ? "image" : "video";
  return (
    <div className="pg-gate">
      <I n={kind === "image" ? "image" : "video"} s="l" />
      <b>{state.storageEmpty ? `No ${noun}s yet` : `Pick a${noun === "image" ? "n" : ""} ${noun} to start`}</b>
      <span className="q">
        {state.storageEmpty
          ? `Upload one and every setting here works on it.`
          : `Every setting here works on your own files, straight from storage.`}
      </span>
      <span className="pg-gate-acts">
        {state.storageEmpty ? (
          <Link className="btn pri" href="/?upload=true">
            <I n="upload" />
            Upload files
          </Link>
        ) : (
          <Btn v="pri" icon="pick" onClick={onPick}>
            Pick a{noun === "image" ? "n" : ""} {noun}
          </Btn>
        )}
      </span>
    </div>
  );
}

export type Fetched = {
  status: "idle" | "loading" | "processing" | "ready" | "error";
  /** Object URL of the bytes received, revoked when the next one lands. */
  src: string | null;
  bytes: number | null;
  type: string | null;
  error: string | null;
  /** Pixel size of an image, read before it is shown so its box is sized from the first frame. */
  w?: number;
  h?: number;
};

/**
 * Fetches a transformed file, waiting 300 ms after the last change so a
 * slider does not send a request per pixel. A 202 means the derivative is
 * being made (always for video, on the Cloud for images too): it asks again
 * as Retry-After says, up to a minute.
 */
export function useTransformed(url: string | null): Fetched {
  const [state, setState] = useState<Fetched>({ status: "idle", src: null, bytes: null, type: null, error: null });
  const last = useRef<string | null>(null);
  useEffect(() => () => {
    if (last.current) URL.revokeObjectURL(last.current);
  }, []);
  useEffect(() => {
    if (!url) {
      setState((s) => ({ ...s, status: "idle", error: null }));
      return;
    }
    const ctrl = new AbortController();
    setState((s) => ({ ...s, status: "loading", error: null }));
    const run = async () => {
      await sleep(300, ctrl.signal);
      for (let tries = 0; tries < 30; tries++) {
        const res = await fetch(url, { signal: ctrl.signal });
        if (res.status === 202) {
          setState((s) => ({ ...s, status: "processing" }));
          const wait = Number(res.headers.get("Retry-After")) || 2;
          await sleep(Math.min(10, Math.max(1, wait)) * 1000, ctrl.signal);
          continue;
        }
        if (!res.ok) throw new Error(await errorText(res));
        const blob = await res.blob();
        const bmp = blob.type.startsWith("image/") ? await createImageBitmap(blob).catch(() => null) : null;
        const dims = bmp ? { w: bmp.width, h: bmp.height } : {};
        bmp?.close();
        const src = URL.createObjectURL(blob);
        if (last.current) URL.revokeObjectURL(last.current);
        last.current = src;
        setState({ status: "ready", src, bytes: blob.size, type: blob.type || res.headers.get("Content-Type"), error: null, ...dims });
        return;
      }
      throw new Error("Still processing after a minute. Try again in a moment.");
    };
    run().catch((e: unknown) => {
      if (ctrl.signal.aborted) return;
      setState((s) => ({ ...s, status: "error", error: e instanceof Error ? e.message : "Request failed" }));
    });
    return () => ctrl.abort();
  }, [url]);
  return state;
}

async function errorText(res: Response) {
  try {
    const body = (await res.clone().json()) as { error?: string; message?: string };
    if (body.error || body.message) return `${res.status}: ${body.error ?? body.message}`;
  } catch {
    /* not JSON */
  }
  return `${res.status} ${res.statusText || "error"}`.trim();
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

/** "−94%", or null when nothing was saved. */
export function savedPct(before: number | null | undefined, after: number | null | undefined) {
  if (!before || after == null) return null;
  return Math.round((1 - after / before) * 100);
}

export { basename, dirname };

/** The image URL as Next.js, React and HTML markup. */
export function imageSnippets(url: string, size: { w: number; h: number } | null) {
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

/** The video URL (or its poster frame) as Next.js, React and HTML markup. */
export function videoSnippets(url: string, poster: boolean) {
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
