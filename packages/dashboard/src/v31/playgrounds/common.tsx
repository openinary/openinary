"use client";

/**
 * What the four Build pages share: the page head, the one-line copy field, the
 * URL / code card, the asset picker, and fetching a transformed file (with the
 * 202 "still processing" answer the Cloud gives a new derivative).
 */
import { dashboardThumbSegment } from "@openinary/core/url/dashboard-thumbs";
import { DOCS_SITE_URL } from "@openinary/site";
import { encodePath, formatFileSize, type StorageFile, useStorageLevel } from "@openinary/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useDashboard } from "../../adapter";
import { useDeliveryBase } from "../../hooks/use-delivery-base";
import { Modal } from "../overlays";
import { Btn, cx, I, Seg, Sk } from "../primitives";
import { useViewport } from "../viewport";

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

/** A copy button and one line of text (a prompt, a command): the whole text is copied. */
export function AgentLine({ text, mono, onCopied }: { text: string | null; mono?: boolean; onCopied?: () => void }) {
  const { copied, copy } = useCopy();
  const parts = !mono && text ? text.replace(/\s+/g, " ").split(/(https?:\/\/\S+)/) : null;
  return (
    <div className="input pg-line">
      <Btn
        v="sm"
        icon={copied ? "check" : "copy"}
        disabled={!text}
        onClick={async () => {
          if (text && (await copy(text))) onCopied?.();
        }}
      >
        {copied ? "Copied" : "Copy"}
      </Btn>
      {text ? (
        <span className={cx("trunc", mono && "mono")} title={text}>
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
            : text}
        </span>
      ) : (
        <Sk w="62%" />
      )}
    </div>
  );
}

const TOK_COLORS = ["pg-t0", "pg-t1", "pg-t2", "pg-t3", "pg-t4"];

export type CodeTab = "url" | "next" | "react" | "html";

/**
 * The delivery URL with its transformation in colour, and the same URL as
 * Next.js, React and HTML markup. `snippets` gets the URL and returns each tab.
 */
export function UrlCard({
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
            icon={copied ? "check" : "copy"}
            disabled={!text}
            onClick={async () => {
              if (text && (await copy(text))) onCopied?.(tab);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Btn>
        </span>
      </div>
      <div className="tb">
        <pre className="mono pg-pre">
          {!ready ? (
            emptyText ? <span className="f">{emptyText}</span> : <Sk w="70%" />
          ) : tab === "url" ? (
            <>
              <span className="f">{base}/t/</span>
              {toks.map((t, i) => (
                <span key={i}>
                  {i > 0 && ","}
                  <span className={cx("seg-tok", TOK_COLORS[i % 5])}>{t}</span>
                </span>
              ))}
              <span>
                {toks.length ? "/" : ""}
                {path}
              </span>
            </>
          ) : (
            text
          )}
        </pre>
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
  useEffect(() => setBad(false), [file.path]);
  const style = { width: size, height: size, borderRadius: Math.round(size / 4.5) };
  if (bad || !base)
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
export function AssetChip({ file, meta, loading, onClick }: { file: StorageFile | null; meta?: React.ReactNode; loading?: boolean; onClick: () => void }) {
  if (loading)
    return (
      <span className="chip">
        <Sk w={120} />
      </span>
    );
  return (
    <button type="button" className="chip pg-asset" onClick={onClick} title={file?.path}>
      {file ? <Thumb file={file} /> : <I n="pick" />}
      <span className="trunc">{file ? basename(file.path) : "Pick an asset"}</span>
      {meta && <span className="f nowrap">· {meta}</span>}
      <I n="down" />
    </button>
  );
}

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
  const noun = kind === "image" ? "images" : "videos";
  const needle = q.trim().toLowerCase();
  const folders = (level.data?.folders ?? []).filter((f) => f.name.toLowerCase().includes(needle));
  const files = (level.data?.files ?? []).filter((f) => f.type === kind && f.name.toLowerCase().includes(needle));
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
      <div className="tray nohead">
        <div className="tb pg-list">
          {level.isPending ? (
            Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="tr pg-row">
                <Sk w={24} h={24} r={6} />
                <Sk w={`${40 + ((i * 17) % 40)}%`} />
                <span />
              </div>
            ))
          ) : level.isError ? (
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
                <button key={f.path} type="button" className="tr click pg-row" onClick={() => { setPath(f.path); setQ(""); }}>
                  <span className="ficon pg-folder">
                    <I n="folder" s="xs" />
                  </span>
                  <span className="trunc">{f.name}</span>
                  <I n="right" s="s" className="f" />
                </button>
              ))}
              {files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  className={cx("tr click pg-row", f.path === current && "sel")}
                  onClick={() => {
                    onPick(f);
                    onOpenChange(false);
                  }}
                >
                  <Thumb file={f} size={24} />
                  <span className="trunc">{f.name}</span>
                  <span className="f num pg-sz">{f.size != null ? formatFileSize(f.size) : ""}</span>
                </button>
              ))}
            </>
          )}
        </div>
      </div>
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
        const src = URL.createObjectURL(blob);
        if (last.current) URL.revokeObjectURL(last.current);
        last.current = src;
        setState({ status: "ready", src, bytes: blob.size, type: blob.type || res.headers.get("Content-Type"), error: null });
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
