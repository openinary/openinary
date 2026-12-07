"use client";

/**
 * Assets at "/" (prototype assets(), assetsM(), assetTile(), folderTile(),
 * batchBar()): list "3 · Compact", grid "B · Name on hover" with stacked
 * folders, tile sizes S/M/L. One folder level is listed at a time
 * (useStorageLevel); search, filter, sort and paging work on that level.
 */
import {
  encodePathList,
  type FolderSummary,
  getMediaType,
  type StorageFile,
  type StorageLevel,
  useHideThumbnails,
  useOpeninary,
  useStorageLevel,
} from "@openinary/ui";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Skeleton } from "skullet/react";

import { useDashboard } from "../../adapter";
import { baseName, useDocumentTitle } from "../../hooks/use-document-title";
import { ROUTES } from "../nav";
import { Menu, MenuItem, MenuLabel, MenuSep } from "../overlays";
import { Btn, cx, FileName, I, More, Seg, Spin } from "../primitives";
import { useShellDetail } from "../shell";
import { useViewport } from "../viewport";
import { type Entry, describe, parentOf, useAssetActions } from "./actions";
import { AssetDetail } from "./detail";
import { useAssetDnd } from "./dnd";
import { ConfirmModal, MoveModal, NameModal } from "./dialogs";
import { fmtDate, fmtSize, mimeOf } from "./format";
import { Thumb } from "./thumb";
import { UploadModal, useUploads } from "./upload";

type FileItem = StorageFile & { kind: "file" };
type FolderItem = { kind: "folder"; path: string; name: string };
type Item = FileItem | FolderItem;
type MenuCtl = { open: boolean; onOpenChange: (open: boolean) => void; align: "start"; side: "bottom" };
type TypeFilter = "image" | "video" | "file";
type SortKey = "name" | "size" | "date";
type Sort = `${SortKey}-${"asc" | "desc"}`;
type Dialog =
  | { kind: "rename"; entry: Entry }
  | { kind: "move"; entries: Entry[] }
  | { kind: "delete"; entries: Entry[]; count?: number }
  | { kind: "newfolder" };

/**
 * Folder counts and preview tiles for the shown folders. Not @openinary/ui's
 * useFolderSummaries: that one never refetches, so counts went stale after a
 * move, upload or delete. Keyed under the storage tree, so invalidateStorage
 * refreshes it with the listing.
 */
function useSummaries(paths: string[]): Record<string, FolderSummary> {
  const openinary = useOpeninary();
  const { data } = useQuery({
    queryKey: ["openinary", "storage-tree", openinary.apiBaseUrl, "summaries", paths],
    enabled: paths.length > 0,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const res = await openinary.fetch(`${openinary.apiBaseUrl}/storage/folder-summaries?paths=${encodePathList(paths)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return ((await res.json()) as { summaries: Record<string, FolderSummary> }).summaries;
    },
  });
  return data ?? {};
}

/* ---------- small persisted preferences (this browser) ---------- */
const PREF_EVENT = "openinary:assets-pref";
function usePref<T extends string>(key: string, fallback: T, allowed: readonly T[]) {
  const value = useSyncExternalStore(
    (cb) => {
      window.addEventListener(PREF_EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(PREF_EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => {
      const v = localStorage.getItem(key) as T | null;
      return v && allowed.includes(v) ? v : fallback;
    },
    () => fallback,
  );
  const set = useCallback(
    (v: T) => {
      localStorage.setItem(key, v);
      window.dispatchEvent(new Event(PREF_EVENT));
    },
    [key],
  );
  return [value, set] as const;
}

/**
 * How many folders and files this folder held last time, so the first
 * skeleton of a visit (or one past what skullet stores) has as many rows
 * and tiles, rebuilt from the real markup at today's width.
 */
const noSubscribe = () => () => {};
function useRememberedCounts(dir: string, level: StorageLevel | undefined) {
  const key = `openinary:media-counts:${dir}`;
  const folders = level?.folders.length;
  const files = level?.files.length;
  useEffect(() => {
    if (folders !== undefined && files !== undefined) localStorage.setItem(key, JSON.stringify({ folders, files }));
  }, [key, folders, files]);
  const raw = useSyncExternalStore(noSubscribe, () => localStorage.getItem(key), () => null);
  try {
    const v = JSON.parse(raw ?? "null");
    if (typeof v?.files === "number") return { folders: v.folders as number, files: v.files as number };
    if (typeof v?.n === "number") return { folders: 0, files: v.n as number };
  } catch {}
  return { folders: 0, files: 8 };
}

/** A folder level with sample names, drawn under the skeleton while the real one loads. */
const SAMPLE_NAMES = ["hero-banner-2026.jpg", "product-shot.png", "team-offsite-recap.mp4", "logo-dark.svg", "landing-header-wide.webp", "avatar.jpg", "campaign-autumn-teaser.mp4", "photo-0142.jpg"];
function sampleLevel(dir: string, counts: { folders: number; files: number }, max: number): StorageLevel {
  const folders = Math.min(counts.folders, max);
  const files = Math.min(counts.files, Math.max(0, max - folders));
  return {
    path: dir,
    folders: Array.from({ length: folders }, (_, k) => ({ name: k % 2 ? "Campaigns" : "Product photos", path: `sample:folder-${k}` })),
    files: Array.from({ length: files }, (_, k) => {
      const name = SAMPLE_NAMES[k % SAMPLE_NAMES.length];
      return { id: `sample-${k}`, name, path: `sample:${k}/${name}`, type: name.endsWith(".mp4") ? "video" : "image", size: 1_240_000, mtime: "2026-11-12T10:00:00Z" };
    }),
  };
}

const SORTS: { key: SortKey; label: string; dirs: [string, string] }[] = [
  { key: "name", label: "Name", dirs: ["A to Z", "Z to A"] },
  { key: "size", label: "Size", dirs: ["Smallest first", "Largest first"] },
  { key: "date", label: "Uploaded", dirs: ["Oldest first", "Newest first"] },
];
const ALL_SORTS = SORTS.flatMap((s) => [`${s.key}-asc`, `${s.key}-desc`]) as Sort[];
const TYPES: [TypeFilter, string, string][] = [
  ["image", "image", "Images"],
  ["video", "film", "Videos"],
  ["file", "file", "Other files"],
];
const fileType = (f: FileItem): TypeFilter => f.type ?? getMediaType(f.name) ?? "file";
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
const inOverlay = (t: EventTarget | null) =>
  t instanceof Element && !!t.closest('[role="dialog"], [role="menu"], [role="alertdialog"], .sov');

export function AssetsView({
  busy = false,
  beforeGrid,
}: {
  /** Cloud's bucket switch: the outgoing bucket's files stay put but can't be used. */
  busy?: boolean;
  /** Headless helpers for the open folder (Cloud's thumbnail generator). */
  beforeGrid?: (folderPath: string | null) => React.ReactNode;
}) {
  const { Link, useSearchParam } = useDashboard();
  const { readOnly } = useOpeninary();
  const vp = useViewport();
  const mobile = vp === "mobile";
  const act = useAssetActions();
  const uploads = useUploads();
  const setDetail = useShellDetail();

  const [folderParam, setFolder] = useSearchParam("folder");
  const [asset, setAsset] = useSearchParam("asset");
  const [uploadParam, setUpload] = useSearchParam("upload");
  const dir = (folderParam ?? "").split("/").filter(Boolean).join("/");
  useDocumentTitle(baseName(asset || dir) || "Assets");

  const [view, setView] = usePref("openinary:media-grid-view", "list", ["list", "grid"] as const);
  const [gsize, setGsize] = usePref("openinary:assets-tile-size", "m", ["s", "m", "l"] as const);
  const [sort, setSort] = usePref<Sort>("openinary:assets-sort", "date-desc", ALL_SORTS);
  const [rowsPref, setRows] = usePref("openinary:assets-rows", "50", ["25", "50", "100"] as const);
  const pageSize = Number(rowsPref);
  const [types, setTypes] = useState<Set<TypeFilter>>(new Set());
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Map<string, Entry>>(new Map());
  const anchor = useRef<string | null>(null);
  const [selMode, setSelMode] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  const { data, error, refetch, isRefetching } = useStorageLevel(dir);
  // Until the level lands, the real list draws sample rows under the skeleton.
  const loading = !data && !error;
  const { folders: nFolders, files: nFiles } = useRememberedCounts(dir, data);
  const level = useMemo(
    () => data ?? sampleLevel(dir, { folders: nFolders, files: nFiles }, pageSize),
    [data, dir, nFolders, nFiles, pageSize],
  );

  // A new folder starts on its first page, with nothing selected.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on navigation
  useEffect(() => {
    setPage(0);
    setSel(new Map());
    setQ("");
    anchor.current = null;
  }, [dir]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: back to page 1 when the list changes shape
  useEffect(() => setPage(0), [q, types, sort, pageSize]);
  useEffect(() => {
    if (uploadParam === "true" && !readOnly) setUploadOpen(true);
  }, [uploadParam, readOnly]);

  /* ---------- the detail panel, in the shell's slot ---------- */
  const closeAsset = useCallback(() => setAsset(null), [setAsset]);
  // One panel for every asset: switching keeps its tab and changes only what differs.
  useEffect(() => {
    setDetail(asset ? { node: <AssetDetail path={asset} onClose={closeAsset} />, onClose: closeAsset } : null);
  }, [asset, closeAsset, setDetail]);
  useEffect(() => () => setDetail(null), [setDetail]);

  /* ---------- the list: filtered, sorted, paged ---------- */
  const { items, total, folderCount } = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const match = (n: string) => !needle || n.toLowerCase().includes(needle);
    const folders: FolderItem[] = level.folders
      .filter((f) => match(f.name))
      .map((f) => ({ kind: "folder", path: f.path, name: f.name }));
    const files: FileItem[] = level.files
      .map((f) => ({ ...f, kind: "file" as const }))
      .filter((f) => match(f.name) && (!types.size || types.has(fileType(f))));
    const [key, order] = sort.split("-") as [SortKey, "asc" | "desc"];
    const sign = order === "asc" ? 1 : -1;
    const byName = (a: { name: string }, b: { name: string }) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    folders.sort((a, b) => (key === "name" ? sign : 1) * byName(a, b));
    files.sort((a, b) => {
      const d =
        key === "size"
          ? (a.size ?? 0) - (b.size ?? 0)
          : key === "date"
            ? Date.parse(a.mtime ?? "0") - Date.parse(b.mtime ?? "0")
            : 0;
      return sign * (d || byName(a, b));
    });
    const all: Item[] = [...folders, ...files];
    return { items: all, total: all.length, folderCount: folders.length };
  }, [level, q, types, sort]);

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(page, pages - 1);
  // Phones load more onto the same list; wider screens turn pages.
  const shown = mobile ? items.slice(0, (cur + 1) * pageSize) : items.slice(cur * pageSize, (cur + 1) * pageSize);
  const shownFolders = shown.filter((i): i is FolderItem => i.kind === "folder");
  const shownFiles = shown.filter((i): i is FileItem => i.kind === "file");
  const [hideThumbs] = useHideThumbnails();
  const summaries = useSummaries(useMemo(() => (loading ? [] : shownFolders.map((f) => f.path)), [loading, shownFolders]));
  // No requests for the sample's thumbnails.
  const thumbOf: typeof act.thumbOf = (...a) => (loading ? "" : act.thumbOf(...a));

  /* ---------- selection ---------- */
  const entryOf = (i: Item): Entry => ({ path: i.path, name: i.name, kind: i.kind });
  const selected = [...sel.values()];
  const selecting = selMode || sel.size > 0;
  const toggle = (i: Item, range?: boolean) => {
    // Read the anchor now: the updater runs later, after it has moved.
    const from = anchor.current;
    setSel((prev) => {
      const next = new Map(prev);
      if (range && from) {
        const a = items.findIndex((x) => x.path === from);
        const b = items.findIndex((x) => x.path === i.path);
        if (a >= 0 && b >= 0) {
          for (const x of items.slice(Math.min(a, b), Math.max(a, b) + 1)) next.set(x.path, entryOf(x));
          return next;
        }
      }
      if (next.has(i.path)) next.delete(i.path);
      else next.set(i.path, entryOf(i));
      return next;
    });
    anchor.current = i.path;
  };
  const allOn = total > 0 && items.every((i) => sel.has(i.path));
  const someOn = !allOn && items.some((i) => sel.has(i.path));
  const selectAll = (on: boolean) => setSel(on ? new Map(items.map((i) => [i.path, entryOf(i)])) : new Map());
  const clearSel = () => {
    setSel(new Map());
    setSelMode(false);
  };

  /* ---------- drag onto a folder to move ---------- */
  const dnd = useAssetDnd({
    enabled: !readOnly && !mobile && !loading,
    dragged: (e) => (sel.has(e.path) ? selected : [e]),
    onMove: async (entries, dest) => {
      const ok = await act.move(entries, dest);
      const moved = entries.find((e) => e.path === asset);
      if (ok && moved) setAsset(dest ? `${dest}/${moved.name}` : moved.name);
      if (ok && entries.some((e) => sel.has(e.path))) clearSel();
    },
  });
  const dndCls = (i: Item) => cx(dnd.over === i.path && "as-drop", dnd.moving?.has(i.path) && "as-moving");

  const open = (i: Item, e?: React.MouseEvent) => {
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) return toggle(i, e.shiftKey);
    if (selecting && mobile) return toggle(i);
    if (i.kind === "folder") setFolder(i.path);
    else setAsset(i.path);
  };

  /* ---------- keyboard: / search, ⌘A, Delete, F2, Escape ---------- */
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.defaultPrevented || inOverlay(e.target) || dialog || uploadOpen) return;
    const typing = isTyping(e.target);
    if (e.key === "/" && !typing) {
      e.preventDefault();
      search.current?.focus();
    } else if (e.key === "Escape") {
      if (typing && e.target === search.current) {
        if (q) setQ("");
        else search.current?.blur();
      } else if (sel.size || selMode) clearSel();
      else if (asset && vp === "desktop") setAsset(null);
    } else if (typing) {
      return;
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && total && !loading) {
      e.preventDefault();
      selectAll(true);
    } else if ((e.key === "Delete" || e.key === "Backspace") && sel.size && !readOnly) {
      e.preventDefault();
      setDialog({ kind: "delete", entries: selected });
    } else if (e.key === "F2" && sel.size === 1 && !readOnly) {
      e.preventDefault();
      setDialog({ kind: "rename", entry: selected[0] });
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  /* ---------- drop files anywhere on the page ---------- */
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");
  const dropProps = readOnly
    ? {}
    : {
        onDragOver: (e: React.DragEvent) => {
          if (!hasFiles(e) || uploadOpen) return;
          e.preventDefault();
          setDragging(true);
        },
        onDragLeave: (e: React.DragEvent) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
        },
        onDrop: (e: React.DragEvent) => {
          if (!hasFiles(e) || uploadOpen) return;
          e.preventDefault();
          setDragging(false);
          uploads.add([...e.dataTransfer.files], dir);
          setUploadOpen(true);
        },
      };

  /* ---------- pieces ---------- */
  const crumbs = dir ? dir.split("/") : [];
  const folderName = crumbs[crumbs.length - 1];
  const filtering = !!q.trim() || types.size > 0;

  // The header's button is the screen's one primary; the empty states repeat it as secondary.
  const uploadBtnAs = (v?: string) =>
    readOnly ? null : uploads.active ? (
      <Btn v={v} onClick={() => setUploadOpen(true)}>
        <Spin />
        {mobile ? `${uploads.items.length - uploads.active}/${uploads.items.length}` : `Uploading ${uploads.items.length - uploads.active} of ${uploads.items.length}`}
      </Btn>
    ) : (
      <Btn v={v} icon="upload" onClick={() => setUploadOpen(true)}>
        Upload
      </Btn>
    );
  const uploadBtn = uploadBtnAs("pri");
  const newFolderBtn = readOnly ? null : (
    <Btn
      icon="folderplus"
      v={mobile ? "ic" : undefined}
      aria-label={mobile ? "New folder" : undefined}
      title={mobile ? "New folder" : undefined}
      onClick={() => setDialog({ kind: "newfolder" })}
    >
      {!mobile && "New folder"}
    </Btn>
  );
  const headActs = mobile ? (
    selecting ? (
      <Btn onClick={clearSel}>Done</Btn>
    ) : (
      <>
        {/* Held while the folder loads, so the buttons beside it stay put. */}
        {(loading || total > 0) && (
          <Btn v="ghost" disabled={loading} onClick={() => setSelMode(true)}>
            Select
          </Btn>
        )}
        {newFolderBtn}
        {uploadBtn}
      </>
    )
  ) : (
    <>
      {newFolderBtn}
      {uploadBtn}
    </>
  );

  const title = (
    <h1 style={{ minWidth: 0 }}>
      <I n="assets" />
      {crumbs.length ? (
        <>
          <button type="button" ref={dnd.folder("")} className={cx("q as-crumb", dnd.over === "" && "as-drop")} onClick={() => setFolder(null)}>
            Assets
          </button>
          {crumbs.map((c, i) => {
            const path = crumbs.slice(0, i + 1).join("/");
            const last = i === crumbs.length - 1;
            return (
              <span key={path} style={{ display: "contents" }}>
                <span className="f" style={{ display: "inline-flex" }}>
                  <I n="right" s="s" />
                </span>
                {last ? (
                  <span className="trunc" aria-current="page">
                    {c}
                  </span>
                ) : (
                  <button type="button" ref={dnd.folder(path)} className={cx("q as-crumb trunc", dnd.over === path && "as-drop")} onClick={() => setFolder(path)}>
                    {c}
                  </button>
                )}
              </span>
            );
          })}
        </>
      ) : (
        "Assets"
      )}
    </h1>
  );

  const head =
    mobile && dir ? (
      <div className="mfolder">
        <div className="mfh">
          <button type="button" className="mback" onClick={() => setFolder(parentOf(dir) || null)}>
            <I n="left" />
            {crumbs.length > 1 ? crumbs[crumbs.length - 2] : "Assets"}
          </button>
          <div className="acts">{headActs}</div>
        </div>
        <h1 className="mft">
          <span className="trunc">{folderName}</span>
          {data && <span className="f num">{total}</span>}
        </h1>
      </div>
    ) : (
      <div className="ph">
        {title}
        <div className="acts">{headActs}</div>
      </div>
    );

  const filterMenu = (
    <Menu
      title="Filter"
      align="start"
      width={200}
      trigger={
        <Btn icon="filter" v={mobile ? "ic" : undefined} aria-label="Filter" className={cx(types.size > 0 && "as-on")}>
          {!mobile && "Filter"}
          {types.size > 0 && <span className="as-count">{types.size}</span>}
        </Btn>
      }
    >
      <MenuLabel>Type</MenuLabel>
      {TYPES.map(([t, icon, label]) => (
        <MenuItem
          key={t}
          icon={icon}
          checked={types.has(t)}
          keepOpen
          onSelect={() =>
            setTypes((prev) => {
              const next = new Set(prev);
              if (next.has(t)) next.delete(t);
              else next.add(t);
              return next;
            })
          }
        >
          {label}
        </MenuItem>
      ))}
      {types.size > 0 && (
        <>
          <MenuSep />
          <MenuItem icon="x" onSelect={() => setTypes(new Set())}>
            Clear filter
          </MenuItem>
        </>
      )}
    </Menu>
  );
  const [sortKey, sortDir] = sort.split("-") as [SortKey, "asc" | "desc"];
  const sortMenu = (
    <Menu
      title="Sort"
      align="start"
      width={200}
      trigger={
        <Btn icon="sort" v={mobile ? "ic" : undefined} aria-label="Sort">
          {!mobile && "Sort"}
        </Btn>
      }
    >
      <MenuLabel>Sort by</MenuLabel>
      {SORTS.map((s) => (
        <MenuItem key={s.key} checked={sortKey === s.key} keepOpen onSelect={() => setSort(`${s.key}-${s.key === "name" ? "asc" : "desc"}`)}>
          {s.label}
        </MenuItem>
      ))}
      <MenuSep />
      {(["asc", "desc"] as const).map((d, k) => (
        <MenuItem key={d} checked={sortDir === d} keepOpen onSelect={() => setSort(`${sortKey}-${d}`)}>
          {SORTS.find((s) => s.key === sortKey)?.dirs[k]}
        </MenuItem>
      ))}
    </Menu>
  );
  const searchBox = (
    <label className="search as-search">
      <I n="search" />
      <input
        ref={search}
        className="v31-bare"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={mobile ? `Search ${dir ? "folder" : "assets"}` : `Search ${folderName || "assets"}`}
        aria-label="Search this folder"
        spellCheck={false}
      />
      {q ? (
        <button type="button" className="as-clear" aria-label="Clear search" onClick={() => setQ("")}>
          <I n="x" s="xs" />
        </button>
      ) : (
        !mobile && <span className="kbd">/</span>
      )}
    </label>
  );
  const viewSeg = (
    <Seg
      label="View"
      value={view}
      onChange={setView}
      options={[
        ["list", <I key="l" n="list" s="s" />],
        ["grid", <I key="g" n="grid" s="s" />],
      ]}
    />
  );
  const toolbar = mobile ? (
    <div className="toolbar mtools">
      {searchBox}
      {filterMenu}
      {sortMenu}
      {viewSeg}
    </div>
  ) : (
    <div className="toolbar">
      {filterMenu}
      {sortMenu}
      {searchBox}
      {view === "grid" && (
        <Seg
          label="Tile size"
          value={gsize}
          onChange={setGsize}
          options={[
            ["s", <I key="s" n="grid" s="s" />],
            ["m", <I key="m" n="columns" s="s" />],
            ["l", <I key="l" n="image" s="s" />],
          ]}
        />
      )}
      {viewSeg}
    </div>
  );

  /* ---------- menus on a row ---------- */
  const fileMenu = (f: FileItem, trigger: React.ReactElement, ctl?: MenuCtl) => {
    const video = f.type === "video";
    const url = act.urlOf(f.path);
    return (
      <Menu title={f.name} width={220} trigger={trigger} {...ctl}>
        <MenuItem icon="copy" disabled={!url} onSelect={() => act.copyUrls([f.path])}>
          Copy URL
        </MenuItem>
        <MenuItem icon={video ? "video" : "image"} href={`${video ? ROUTES.videos : ROUTES.images}?asset=${encodeURIComponent(f.path)}`}>
          {video ? "Open in Videos" : "Open in Images"}
        </MenuItem>
        {url && (
          <MenuItem icon="ext" href={url} external>
            Open original
          </MenuItem>
        )}
        <MenuItem icon="download" onSelect={() => act.downloadFile(f.path, f.name)}>
          Download
        </MenuItem>
        <MenuItem icon="hash" onSelect={() => act.copy(f.path, "ID")}>
          Copy ID
        </MenuItem>
        {!readOnly && (
          <>
            <MenuSep />
            <MenuItem icon="pick" kbd={mobile ? undefined : "F2"} onSelect={() => setDialog({ kind: "rename", entry: entryOf(f) })}>
              Rename
            </MenuItem>
            <MenuItem icon="folder" onSelect={() => setDialog({ kind: "move", entries: [entryOf(f)] })}>
              Move to folder…
            </MenuItem>
            <MenuSep />
            <MenuItem icon="trash" danger kbd={mobile ? undefined : "⌫"} onSelect={() => setDialog({ kind: "delete", entries: [entryOf(f)] })}>
              Delete
            </MenuItem>
          </>
        )}
      </Menu>
    );
  };
  const countOf = (path: string) => {
    if (loading) return "12";
    const s = summaries[path];
    return s ? `${s.itemCount}${s.truncated ? "+" : ""}` : null;
  };
  const itemsOf = (path: string) => {
    if (loading) return "12 items";
    const s = summaries[path];
    return s ? `${countOf(path)} ${s.itemCount === 1 && !s.truncated ? "item" : "items"}` : "";
  };
  const folderMenu = (f: FolderItem, trigger: React.ReactElement, ctl?: MenuCtl) => (
    <Menu title={f.name} width={240} trigger={trigger} {...ctl}>
      <MenuItem icon="folder" onSelect={() => setFolder(f.path)}>
        Open
      </MenuItem>
      <MenuItem icon="download" onSelect={() => act.download([entryOf(f)])}>
        Download .zip
      </MenuItem>
      {!readOnly && (
        <>
          <MenuSep />
          <MenuItem icon="pick" onSelect={() => setDialog({ kind: "rename", entry: entryOf(f) })}>
            Rename
          </MenuItem>
          <MenuItem icon="folder" onSelect={() => setDialog({ kind: "move", entries: [entryOf(f)] })}>
            Move to folder…
          </MenuItem>
          <MenuSep />
          <MenuItem
            icon="trash"
            danger
            onSelect={() =>
              setDialog({ kind: "delete", entries: [entryOf(f)], count: summaries[f.path]?.itemCount })
            }
          >
            {summaries[f.path]?.itemCount
              ? `Delete folder and ${countOf(f.path)} item${summaries[f.path].itemCount === 1 ? "" : "s"}`
              : "Delete folder"}
          </MenuItem>
        </>
      )}
    </Menu>
  );
  const quick = (f: FileItem) => (
    // biome-ignore lint/a11y/noStaticElementInteractions: stops the row's click
    <span className="hov" skullet-ignore="" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Btn v="ic ghost sm" title="Copy URL" aria-label={`Copy URL of ${f.name}`} onClick={() => act.copyUrls([f.path])}>
        <I n="link" s="s" />
      </Btn>
      <Btn v="ic ghost sm" title="Download" aria-label={`Download ${f.name}`} onClick={() => act.downloadFile(f.path, f.name)}>
        <I n="download" s="s" />
      </Btn>
    </span>
  );
  /* ---------- right-click: the item's menu at the pointer, the selection's on a selected item ---------- */
  const [ctx, setCtx] = useState<{ item: Item; x: number; y: number } | null>(null);
  const onCtx = (i: Item) =>
    mobile || loading
      ? undefined
      : (e: React.MouseEvent) => {
          e.preventDefault();
          setCtx({ item: i, x: e.clientX, y: e.clientY });
        };
  const ctxMenu = () => {
    if (!ctx) return null;
    const ctl: MenuCtl = { open: true, onOpenChange: (o) => !o && setCtx(null), align: "start", side: "bottom" };
    // A zero-size anchor at the pointer, outside the page's zoom so the coordinates hold.
    const at = <span aria-hidden style={{ position: "fixed", left: ctx.x, top: ctx.y, width: 0, height: 0 }} />;
    const bulk = sel.size > 1 && sel.has(ctx.item.path);
    const nf = selected.some((e) => e.kind === "folder");
    const menu = bulk ? (
      <Menu title={`${describe(selected)} selected`} width={220} trigger={at} {...ctl}>
        <MenuLabel>{describe(selected)} selected</MenuLabel>
        {!readOnly && (
          <MenuItem icon="folder" onSelect={() => setDialog({ kind: "move", entries: selected })}>
            Move to folder…
          </MenuItem>
        )}
        <MenuItem icon="download" onSelect={() => act.download(selected)}>
          Download .zip
        </MenuItem>
        {!nf && (
          <MenuItem icon="link" onSelect={() => act.copyUrls(selected.map((e) => e.path))}>
            Copy URLs
          </MenuItem>
        )}
        <MenuItem icon="x" onSelect={clearSel}>
          Clear selection
        </MenuItem>
        {!readOnly && (
          <>
            <MenuSep />
            <MenuItem icon="trash" danger onSelect={() => setDialog({ kind: "delete", entries: selected })}>
              Delete {describe(selected)}
            </MenuItem>
          </>
        )}
      </Menu>
    ) : ctx.item.kind === "folder" ? (
      folderMenu(ctx.item, at, ctl)
    ) : (
      fileMenu(ctx.item, at, ctl)
    );
    return createPortal(<span key={`${ctx.x},${ctx.y}`}>{menu}</span>, document.body);
  };

  const check = (i: Item) => {
    const on = sel.has(i.path);
    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        aria-label={`Select ${i.name}`}
        className={cx("check", on && "on")}
        onClick={(e) => {
          e.stopPropagation();
          toggle(i, e.shiftKey);
        }}
      >
        {on && <I n="check" />}
      </button>
    );
  };
  const lead = (i: Item, lg?: boolean) =>
    i.kind === "folder" ? (
      <span className={cx("ficon as-fold", lg && "lg")}>
        <I n="folder" />
      </span>
    ) : (
      <span className={cx("thumb as-tw", lg && "lg")}>
        <Thumb src={thumbOf(i.path, i.type)} type={i.type} />
      </span>
    );

  /* ---------- body ---------- */
  const narrow = vp === "desktop" && !!asset;
  // The actions column holds only the menu: the hover buttons float over the date (v31.css .alist .acts-cell .hov).
  const cols = narrow ? "16px minmax(0,1fr) 64px 96px 22px" : "16px minmax(0,1fr) 104px 72px 116px 22px";
  const pick = <T,>(cells: T[]) => (narrow ? cells.filter((_, k) => k !== 2) : cells);
  const sortHead = (key: SortKey, label: string) => (
    <button
      type="button"
      className={cx("as-th", sortKey === key && "on")}
      onClick={() => setSort(`${key}-${sortKey === key ? (sortDir === "asc" ? "desc" : "asc") : key === "name" ? "asc" : "desc"}`)}
      aria-label={`Sort by ${label}`}
    >
      {label}
      {sortKey === key && <I n="down" className={sortDir === "asc" ? "as-up" : undefined} />}
    </button>
  );
  const headCheck = (
    <button
      type="button"
      role="checkbox"
      aria-checked={allOn ? true : someOn ? "mixed" : false}
      aria-label="Select all"
      className={cx("check", allOn && "on", someOn && "mixed")}
      onClick={() => selectAll(!allOn)}
    >
      {allOn ? <I n="check" /> : someOn ? <i className="dash" /> : null}
    </button>
  );

  const from = cur * pageSize + 1;
  const to = Math.min(total, (cur + 1) * pageSize);
  const footer =
    total === 0 ? null : mobile ? (
      <div className="tf mtf">
        <span className="num">
          {shown.length.toLocaleString("en-US")} of {total.toLocaleString("en-US")}
        </span>
        {shown.length < total && <Btn onClick={() => setPage(cur + 1)}>Load more</Btn>}
      </div>
    ) : (
      <div className="tf">
        <span className="num">
          Showing {from.toLocaleString("en-US")} to {to.toLocaleString("en-US")} of {total.toLocaleString("en-US")}
        </span>
        <div className="rows">
          Rows
          <Menu
            width={120}
            title="Rows per page"
            trigger={
              <button type="button" className="chip">
                {pageSize}
                <I n="down" />
              </button>
            }
          >
            {(["25", "50", "100"] as const).map((n) => (
              <MenuItem key={n} checked={rowsPref === n} onSelect={() => setRows(n)}>
                {n}
              </MenuItem>
            ))}
          </Menu>
          <div className="pager">
            <button type="button" aria-label="Previous page" disabled={cur === 0} onClick={() => setPage(cur - 1)}>
              <I n="left" s="s" />
            </button>
            <span className="num">
              {cur + 1} / {pages}
            </span>
            <button type="button" aria-label="Next page" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>
              <I n="right" s="s" />
            </button>
          </div>
        </div>
      </div>
    );

  const emptyState = () => {
    if (filtering)
      return (
        <State icon="search" title={q.trim() ? `Nothing matches “${q.trim()}”` : "Nothing of this type here"}>
          <Btn
            onClick={() => {
              setQ("");
              setTypes(new Set());
            }}
          >
            Clear {q.trim() && types.size ? "search and filter" : q.trim() ? "search" : "filter"}
          </Btn>
        </State>
      );
    if (dir)
      return (
        <State icon="folder" title="This folder is empty" sub={readOnly ? undefined : "Drop files here or upload them."}>
          {uploadBtnAs()}
        </State>
      );
    return (
      <State
        icon="assets"
        title="No files yet"
        sub={readOnly ? "Files show up here once someone uploads them." : "Drop images and videos here, upload them, or let your agent do it."}
      >
        {!readOnly && (
          <>
            {uploadBtnAs()}
            <Link className="btn" href={ROUTES.home}>
              <I n="plug2" />
              Get started
            </Link>
          </>
        )}
      </State>
    );
  };

  let body: React.ReactNode;
  if (error && !data) {
    body = (
      <div className="tray nohead">
        <div className="tb">
          <State icon="alert" title="Couldn’t load this folder" sub={error instanceof Error ? error.message : undefined}>
            <Btn icon="refresh" loading={isRefetching} onClick={() => refetch()}>
              Try again
            </Btn>
          </State>
        </div>
      </div>
    );
  } else if (!total) {
    body = (
      <div className="tray nohead">
        <div className="tb">{emptyState()}</div>
      </div>
    );
  } else if (view === "grid") {
    body = (
      <>
        {shownFolders.length > 0 && (
          <div className={`fgrid fg3 gs-${gsize}`}>
            {shownFolders.map((f) => {
              const pics = hideThumbs ? [] : (summaries[f.path]?.previewItems.slice(0, 3) ?? []);
              const on = sel.has(f.path);
              return (
                // biome-ignore lint/a11y/useSemanticElements: a tile holding its own buttons
                <div
                  key={f.path}
                  role="button"
                  tabIndex={0}
                  aria-label={`Folder ${f.name}`}
                  ref={dnd.item(entryOf(f))}
                  className={cx("ft ft3", on && "on", ctx?.item.path === f.path && "hover", dndCls(f))}
                  onClick={(e) => open(f, e)}
                  onContextMenu={onCtx(f)}
                  onKeyDown={(e) => e.key === "Enter" && open(f)}
                >
                  <span className="tcheck" skullet-ignore="">{check(f)}</span>
                  <div className="fpic stack">
                    {pics.length ? (
                      pics
                        .slice()
                        .reverse()
                        .map((p, k) => (
                          <span key={p.path} style={{ "--k": pics.length === 1 ? 1 : 2 - k - (3 - pics.length) } as React.CSSProperties}>
                            <Thumb src={thumbOf(p.path, p.type, "square")} type={p.type} />
                          </span>
                        ))
                    ) : (
                      <I n="folder" s="l" />
                    )}
                  </div>
                  <div className="fl">
                    <b className="trunc">{f.name}</b>
                    <span>{countOf(f.path) ?? ""}</span>
                  </div>
                  {/* biome-ignore lint/a11y/noStaticElementInteractions: stops the tile's click */}
                  <span className="as-fmore" skullet-ignore="" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    {folderMenu(f, <More aria-label={`More for ${f.name}`} />)}
                  </span>
                </div>
              );
            })}
            {!readOnly && !mobile && !filtering && cur === pages - 1 && (
              <button type="button" className="ft ft3 newf" onClick={() => setDialog({ kind: "newfolder" })}>
                {/* Sized like a folder tile; the label centres on the whole tile. */}
                <div className="fpic" />
                <div className="fl">
                  <b>&nbsp;</b>
                </div>
                <span className="nf">
                  <I n="plus" />
                  <span>New folder</span>
                </span>
              </button>
            )}
          </div>
        )}
        {shownFiles.length > 0 && (
          <div className={`agrid agb gs-${gsize}`}>
            {shownFiles.map((f) => (
              // biome-ignore lint/a11y/useSemanticElements: a tile holding its own buttons
              <div
                key={f.path}
                role="button"
                tabIndex={0}
                aria-label={f.name}
                ref={dnd.item(entryOf(f))}
                className={cx("at atb", (sel.has(f.path) || asset === f.path) && "on", ctx?.item.path === f.path && "hover", dndCls(f))}
                onClick={(e) => open(f, e)}
                onContextMenu={onCtx(f)}
                onKeyDown={(e) => e.key === "Enter" && open(f)}
              >
                <div className="pic">
                  <Thumb src={thumbOf(f.path, f.type)} type={f.type} />
                  {f.type === "video" && (
                    <span className="vdur">
                      <I n="play" s="xs" />
                      {mimeOf(f.name).split("/")[1]?.toUpperCase().replace("QUICKTIME", "MOV")}
                    </span>
                  )}
                  <span className="tcheck" skullet-ignore="">{check(f)}</span>
                  <span className="tacts">{quick(f)}</span>
                  <span className="ovl" skullet-ignore="">
                    <b><FileName name={f.name} /></b>
                    <span>{fmtSize(f.size)}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
        {footer && <div className="tray nohead as-gfoot">{footer}</div>}
      </>
    );
  } else if (mobile) {
    body = (
      <div className="tray nohead mlist">
        <div className="tb">
          {shown.map((i) => (
            // biome-ignore lint/a11y/useSemanticElements: a row holding its own buttons
            <div
              key={i.path}
              role="button"
              tabIndex={0}
              className={cx("tr click mrow", (sel.has(i.path) || asset === i.path) && "sel")}
              onClick={(e) => open(i, e)}
              onKeyDown={(e) => e.key === "Enter" && open(i)}
            >
              {selecting && check(i)}
              {lead(i, true)}
              <span className="two">
                {i.kind === "folder" ? <span className="trunc">{i.name}</span> : <FileName name={i.name} />}
                <span className="f trunc num">
                  {i.kind === "folder"
                    ? countOf(i.path) != null
                      ? itemsOf(i.path)
                      : "Folder"
                    : [fmtSize(i.size), fmtDate(i.mtime)].filter(Boolean).join(" · ")}
                </span>
              </span>
              {!selecting && (
                // biome-ignore lint/a11y/noStaticElementInteractions: stops the row's click
                <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  {i.kind === "folder"
                    ? folderMenu(i, <More aria-label={`More for ${i.name}`} />)
                    : fileMenu(i, <More aria-label={`More for ${i.name}`} />)}
                </span>
              )}
            </div>
          ))}
        </div>
        {footer}
      </div>
    );
  } else {
    const style = { gridTemplateColumns: cols };
    body = (
      <div className="tray alist lv3">
        <div className="th" style={style}>
          {pick([
            <span key="c">{headCheck}</span>,
            <span key="n">{sortHead("name", "Name")}</span>,
            <span key="t">Type</span>,
            <span key="s">{sortHead("size", "Size")}</span>,
            <span key="d">{sortHead("date", "Uploaded")}</span>,
            <span key="a" />,
          ])}
        </div>
        <div className="tb">
          {shown.map((i) => (
            // biome-ignore lint/a11y/useSemanticElements: a row holding its own buttons
            <div
              key={i.path}
              role="button"
              tabIndex={0}
              aria-label={i.kind === "folder" ? `Folder ${i.name}` : i.name}
              ref={dnd.item(entryOf(i))}
              className={cx("tr click", (sel.has(i.path) || asset === i.path) && "sel", ctx?.item.path === i.path && "hover", dndCls(i))}
              style={style}
              onClick={(e) => open(i, e)}
              onContextMenu={onCtx(i)}
              onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && open(i)}
            >
              {pick([
                <span key="c" className="as-cell">
                  {check(i)}
                </span>,
                <span key="n" className="as-cell">
                  {lead(i)}
                  {i.kind === "folder" ? <span className="trunc" title={i.name}>{i.name}</span> : <FileName name={i.name} />}
                </span>,
                <span key="t" className="as-cell">
                  <span className="mono f trunc">{i.kind === "folder" ? "Folder" : mimeOf(i.name)}</span>
                </span>,
                <span key="s" className="as-cell">
                  <span className="q num">
                    {i.kind === "folder" ? itemsOf(i.path) : fmtSize(i.size)}
                  </span>
                </span>,
                <span key="d" className="as-cell">
                  <span className="q num trunc">{i.kind === "file" ? fmtDate(i.mtime) : ""}</span>
                </span>,
                // biome-ignore lint/a11y/noStaticElementInteractions: stops the row's click
                <span key="a" className="as-cell" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  <span className="acts-cell">
                    {i.kind === "file" && quick(i)}
                    {i.kind === "folder"
                      ? folderMenu(i, <More aria-label={`More for ${i.name}`} />)
                      : fileMenu(i, <More aria-label={`More for ${i.name}`} />)}
                  </span>
                </span>,
              ])}
            </div>
          ))}
        </div>
        {footer}
      </div>
    );
  }

  /* ---------- batch bar ---------- */
  const nf = selected.filter((e) => e.kind === "folder").length;
  const batch =
    sel.size === 0 ? null : mobile ? (
      <div className="batch bm as-batch">
        {!readOnly && (
          <button type="button" className="bb" onClick={() => setDialog({ kind: "move", entries: selected })}>
            <I n="folder" />
            <span>Move</span>
          </button>
        )}
        <button type="button" className="bb" onClick={() => act.download(selected)}>
          <I n="download" />
          <span>{nf || sel.size > 1 ? "Zip" : "Download"}</span>
        </button>
        {!nf && (
          <button type="button" className="bb" onClick={() => act.copyUrls(selected.map((e) => e.path))}>
            <I n="link" />
            <span>Copy URLs</span>
          </button>
        )}
        {!readOnly && (
          <button type="button" className="bb danger" onClick={() => setDialog({ kind: "delete", entries: selected })}>
            <I n="trash" />
            <span>Delete</span>
          </button>
        )}
      </div>
    ) : (
      <div className="batch as-batch" role="toolbar" aria-label="Selection">
        <span className="bn">{describe(selected)} selected</span>
        <span className="sep" />
        {!readOnly && (
          <Btn icon="folder" onClick={() => setDialog({ kind: "move", entries: selected })}>
            Move to…
          </Btn>
        )}
        <Btn icon="download" onClick={() => act.download(selected)}>
          {nf || sel.size > 1 ? "Download .zip" : "Download"}
        </Btn>
        {!nf && (
          <Btn icon="link" onClick={() => act.copyUrls(selected.map((e) => e.path))}>
            {sel.size > 1 ? "Copy URLs" : "Copy URL"}
          </Btn>
        )}
        {!readOnly && (
          <Btn icon="trash" v="danger" onClick={() => setDialog({ kind: "delete", entries: selected })}>
            Delete
          </Btn>
        )}
        <span className="sep" />
        <Btn v="ic ghost" aria-label="Clear selection" onClick={clearSel}>
          <I n="x" s="s" />
        </Btn>
      </div>
    );

  /* ---------- dialogs ---------- */
  const closeDialog = (o: boolean) => !o && setDialog(null);
  const del = dialog?.kind === "delete" ? dialog : null;
  const delOne = del?.entries.length === 1 ? del.entries[0] : null;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a drop target for files
    <div
      className={cx("page as-page", selecting && "selm", busy && "as-busy")}
      aria-busy={busy || undefined}
      {...dropProps}
    >
      {beforeGrid?.(dir || null)}
      {head}
      {toolbar}
      {mobile && selecting && !loading && total > 0 && (
        <div className="msel-h">
          <button type="button" className="selall" onClick={() => selectAll(!allOn)}>
            <span className={cx("check", allOn && "on")}>{allOn && <I n="check" />}</span>
            Select all
          </button>
          <span className="f">{sel.size} selected</span>
        </div>
      )}
      <Skeleton loading={loading} id={`assets:${mobile ? "m" : view === "grid" ? `grid-${gsize}` : narrow ? "list-narrow" : "list"}:${dir}`} label="Loading assets">
        {body}
      </Skeleton>
      {batch}
      {ctxMenu()}
      {dragging && (
        <div className="as-dropzone" aria-hidden>
          <div>
            <I n="upload" s="l" />
            <b>Drop to upload</b>
            <span className="f">to {folderName || "All assets"}</span>
          </div>
        </div>
      )}

      {!readOnly && (
        <UploadModal
          open={uploadOpen}
          onOpenChange={(o) => {
            setUploadOpen(o);
            if (!o && uploadParam) setUpload(null);
          }}
          folder={dir}
          uploads={uploads}
          onView={(f) => setFolder(f || null)}
        />
      )}
      {!readOnly && (
        <>
          <NameModal
            open={dialog?.kind === "newfolder"}
            onOpenChange={closeDialog}
            title={folderName ? `New folder in ${folderName}` : "New folder"}
            confirm="Create folder"
            onSubmit={async (name) => {
              try {
                await act.createFolder(dir, name);
                return null;
              } catch (e) {
                return e instanceof Error ? e.message : "Couldn’t create the folder";
              }
            }}
          />
          <NameModal
            open={dialog?.kind === "rename"}
            onOpenChange={closeDialog}
            title={dialog?.kind === "rename" ? `Rename ${dialog.entry.name}` : "Rename"}
            initial={dialog?.kind === "rename" ? dialog.entry.name : ""}
            keepExtension={dialog?.kind === "rename" && dialog.entry.kind === "file"}
            confirm="Rename"
            onSubmit={async (name) => {
              if (dialog?.kind !== "rename") return null;
              const next = await act.rename(dialog.entry, name);
              if (!next) return "Couldn’t rename it. Try another name.";
              if (asset === dialog.entry.path) setAsset(next);
              setSel(new Map());
              return null;
            }}
          />
          <MoveModal
            open={dialog?.kind === "move"}
            onOpenChange={closeDialog}
            entries={dialog?.kind === "move" ? dialog.entries : []}
            from={dir}
            onMove={async (dest) => {
              if (dialog?.kind !== "move") return false;
              const ok = await act.move(dialog.entries, dest);
              const moved = dialog.entries.find((e) => e.path === asset);
              if (ok && moved) setAsset(dest ? `${dest}/${moved.name}` : moved.name);
              clearSel();
              return ok;
            }}
          />
          <ConfirmModal
            open={!!del}
            onOpenChange={closeDialog}
            title={delOne ? `Delete ${delOne.name}?` : `Delete ${describe(del?.entries ?? [])}?`}
            desc={
              delOne?.kind === "folder"
                ? del?.count
                  ? `The folder and the ${del.count} item${del.count === 1 ? "" : "s"} in it are removed.`
                  : "The folder and everything in it are removed."
                : del?.entries.some((e) => e.kind === "folder")
                  ? "Folders go with everything in them."
                  : "The files and their renditions are removed from the bucket."
            }
            confirm="Delete"
            onConfirm={async () => {
              if (!del) return;
              await act.remove(del.entries);
              if (asset && del.entries.some((e) => asset === e.path || asset.startsWith(`${e.path}/`))) setAsset(null);
              if (dir && del.entries.some((e) => dir === e.path || dir.startsWith(`${e.path}/`))) setFolder(null);
              clearSel();
            }}
          />
        </>
      )}
    </div>
  );
}

function State({
  icon,
  title,
  sub,
  children,
}: {
  icon: string;
  title: string;
  sub?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="as-empty">
      <span className="as-emark">
        <I n={icon} />
      </span>
      <b>{title}</b>
      {sub && <span className="f">{sub}</span>}
      {children && <div className="as-eacts">{children}</div>}
    </div>
  );
}
