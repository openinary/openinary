"use client";

/**
 * Uploader: the drop zone of @openinary/file-uploader, live. Files dropped
 * here really upload (with the dashboard session) to the folder set on the
 * left, under their own name or a random ID, and the prompt below carries
 * the same settings to the user's coding agent.
 */
import {
  DEFAULT_ACCEPT,
  type FileUploadState,
  formatFileSize,
  invalidateStorage,
  useFileUpload,
  useOpeninary,
  useStorageLevel,
} from "@openinary/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { useDocumentTitle } from "../../hooks/use-document-title";
import { useDeliveryBase } from "../../hooks/use-delivery-base";
import { Menu, MenuItem, MenuLabel, MenuSep } from "../overlays";
import { Badge, Btn, cx, I, Meter, Seg, Sk } from "../primitives";
import { AgentLine, DocsBtn, deliveryUrl, docs, PageHead, useIsCloud } from "./common";

type Kind = "Images" | "Videos" | "Audio" | "Any";
const AUDIO: Record<string, string[]> = {
  "audio/wav": [".wav"],
  "audio/x-wav": [".wav"],
  "audio/mpeg": [".mp3"],
  "audio/ogg": [".ogg"],
};
const pick = (prefix: string) => Object.fromEntries(Object.entries(DEFAULT_ACCEPT).filter(([m]) => m.startsWith(prefix)));
const ACCEPT: Record<Exclude<Kind, "Any">, Record<string, string[]>> = {
  Images: pick("image/"),
  Videos: pick("video/"),
  Audio: AUDIO,
};
const ANY = { ...DEFAULT_ACCEPT, ...AUDIO };

/** What a folder name may be: the API's rules, roughly (it cleans the rest). */
const cleanFolder = (v: string) =>
  v
    .replace(/\\/g, "/")
    .split("/")
    .map((p) => p.trim().replace(/[^\w.-]+/g, "-"))
    .filter((p) => p && p !== "." && p !== "..")
    .join("/");

export function UploaderPage() {
  useDocumentTitle("Uploader");
  const isCloud = useIsCloud();
  const { apiBaseUrl, readOnly } = useOpeninary();
  const base = useDeliveryBase();
  const queryClient = useQueryClient();
  const [kinds, setKinds] = useState<Kind[]>(["Images", "Videos"]);
  const [maxMb, setMaxMb] = useState(50);
  const [maxFiles, setMaxFiles] = useState(10);
  const [folder, setFolder] = useState("uploads");
  const [names, setNames] = useState<"original" | "random">("original");
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const any = kinds.includes("Any");
  const accept = any ? ANY : Object.assign({}, ...kinds.map((k) => ACCEPT[k as Exclude<Kind, "Any">]));
  const up = useFileUpload({
    baseUrl: apiBaseUrl,
    folder,
    fileNames: names,
    accept,
    maxSize: maxMb * 1024 * 1024,
    maxFiles,
    onSuccess: () => void invalidateStorage(queryClient),
  });
  // Uploads start as soon as files are in (the hook's upload() reads the files of its render).
  const { files, upload, isUploading } = up;
  useEffect(() => {
    if (!isUploading && files.some((f) => f.status === "idle")) void upload();
  }, [files, upload, isUploading]);

  const toggleKind = (k: Kind) =>
    setKinds((cur) => {
      if (k === "Any") return cur.includes("Any") ? ["Images", "Videos"] : ["Any"];
      const rest = cur.filter((x) => x !== "Any");
      const next = rest.includes(k) ? rest.filter((x) => x !== k) : [...rest, k];
      return next.length ? next : cur;
    });

  const kindText = any ? "any file" : kinds.map((k) => k.toLowerCase()).join(" and ");
  const docPath = isCloud ? "cloud/file-uploader" : "guides/file-uploader";
  const prompt = `Add the Openinary file uploader to my app by following ${docs(`${docPath}/index.md`)}. Accept ${kindText}, up to ${maxMb} MB and ${maxFiles} file${maxFiles > 1 ? "s" : ""}, in the ${folder || "root"} folder${
    names === "random" ? `, stored under a random ID (fileNames="random")` : ""
  }.`;
  const add = (list: FileList | null) => {
    if (list?.length) up.addFiles(list);
  };

  return (
    <div className="page">
      <PageHead icon="uploader" title="Uploader">
        <DocsBtn href={docs(docPath)} />
      </PageHead>
      <div className="toolbar">
        <span className="f pg-tl0">Variant</span>
        <Seg label="Variant" options={[["drop", "Drop zone"]]} value="drop" onChange={() => {}} />
      </div>
      <div className="play">
        <div className="tray nohead">
          <div className="tb">
            <div className="ctrl">
              <div className="ch">Files</div>
              <div className="pg-kinds" role="group" aria-label="Accepted files">
                {(["Images", "Videos", "Audio", "Any"] as Kind[]).map((k) => (
                  <button key={k} type="button" aria-pressed={kinds.includes(k)} className={cx("badge pg-kind", kinds.includes(k) && "on")} onClick={() => toggleKind(k)}>
                    {k}
                  </button>
                ))}
              </div>
              <div className="pg-two pg-mt">
                <div>
                  <span className="lbl">Max size</span>
                  <IntField value={maxMb} min={1} max={5000} unit="MB" label="Max size in MB" onChange={setMaxMb} />
                </div>
                <div>
                  <span className="lbl">Max files</span>
                  <IntField value={maxFiles} min={1} max={100} label="Max files" onChange={setMaxFiles} />
                </div>
              </div>
            </div>
            <div className="ctrl">
              <div className="ch">Storage</div>
              <span className="lbl">Folder</span>
              <FolderField value={folder} onChange={setFolder} />
              <span className="lbl pg-mt">File names</span>
              <Seg<"original" | "random">
                className="full"
                label="File names"
                options={[
                  ["original", "Keep original"],
                  ["random", "Random ID"],
                ]}
                value={names}
                onChange={setNames}
              />
            </div>
          </div>
        </div>
        <div className="stack pg-stack">
          <div className="tray">
            <div className="th pg-win">
              <span className="pg-dots" aria-hidden>
                <i />
                <i />
                <i />
              </span>
              <span>Preview</span>
              <span className="f pg-live">{readOnly ? "Read only" : `Uploads to /${folder}`}</span>
            </div>
            <div className="tb">
              <div className="pg-dropwrap">
                <div
                  role="button"
                  tabIndex={readOnly ? -1 : 0}
                  aria-disabled={readOnly}
                  aria-label="Upload files. Click to browse or drop files here."
                  className={cx("pg-drop", over && "over", readOnly && "pg-off")}
                  onClick={() => !readOnly && input.current?.click()}
                  onKeyDown={(e) => {
                    if (!readOnly && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      input.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!readOnly) setOver(true);
                  }}
                  onDragLeave={() => setOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOver(false);
                    if (!readOnly) add(e.dataTransfer.files);
                  }}
                >
                  <I n="uploader" s="l" />
                  <div className="pg-dt">
                    Drop files here or <span className="pg-acc">browse</span>
                  </div>
                  <div className="f pg-ds">
                    {any ? "Any file" : kinds.join(", ")} · {maxMb} MB max
                  </div>
                  <input
                    ref={input}
                    type="file"
                    className="sr-only"
                    hidden
                    multiple={maxFiles > 1}
                    accept={Array.from(new Set(Object.values(accept).flat())).join(",")}
                    onChange={(e) => {
                      add(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>
              {files.length > 0 && (
                <div className="pg-files">
                  {files.map((f) => (
                    <FileRow key={f.id} f={f} base={base} onRemove={() => up.removeFile(f.id)} onRetry={() => void up.retry(f.id)} />
                  ))}
                  <div className="pg-files-foot">
                    <span className="f">
                      {files.filter((f) => f.status === "success").length} of {files.length} uploaded
                    </span>
                    <Btn v="sm ghost" disabled={isUploading} onClick={up.clear}>
                      Clear
                    </Btn>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="pg-add">
            <div className="sec pg-sec0">
              <h2>Add it to your app</h2>
            </div>
            <AgentLine text={prompt} />
            <div className="q pg-hint">
              Prefer to set it up yourself?{" "}
              <a href={docs(docPath)} target="_blank" rel="noreferrer" className="pg-acc">
                Read the uploader docs <I n="ext" s="xs" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FileRow({ f, base, onRemove, onRetry }: { f: FileUploadState; base: string | null; onRemove: () => void; onRetry: () => void }) {
  const stored = f.result?.path;
  return (
    <div className="tr pg-frow">
      {f.previewUrl ? (
        <img className="thumb" src={f.previewUrl} alt="" />
      ) : (
        <span className={cx("ficon", f.status === "error" && "pg-ferr")}>
          <I n={f.file.type.startsWith("video/") ? "film" : "file"} s="s" />
        </span>
      )}
      <span className="pg-fname">
        <span className="trunc" title={f.name}>
          {f.name}
        </span>
        {stored && stored.split("/").pop() !== f.name && <span className="f trunc pg-stored">Stored as {stored}</span>}
        {f.status === "uploading" && <Meter p={f.progress} color="var(--acc)" />}
      </span>
      <span className="pg-fr">
        {f.status === "uploading" ? (
          <span className="f num pg-pct">
            {f.progress}% · {formatFileSize(f.size)}
          </span>
        ) : f.status === "success" ? (
          <>
            {base && stored && (
              <a className="btn ic sm" href={deliveryUrl(base, "", stored)} target="_blank" rel="noreferrer" aria-label="Open" title="Open">
                <I n="ext" />
              </a>
            )}
            <Badge sq="var(--green)">Uploaded</Badge>
          </>
        ) : f.status === "error" ? (
          <>
            <span className="pg-bad pg-ferrt" title={f.error}>
              <I n="alert" s="s" />
              <span className="trunc">{f.error}</span>
            </span>
            {!/allowed|exceeds/.test(f.error ?? "") && (
              <Btn v="ic sm" aria-label="Retry" title="Retry" onClick={onRetry}>
                <I n="refresh" />
              </Btn>
            )}
          </>
        ) : f.status === "aborted" ? (
          <span className="f">Cancelled</span>
        ) : (
          <span className="f">Waiting…</span>
        )}
        {f.status !== "uploading" && (
          <Btn v="ic sm ghost" aria-label="Remove" title="Remove" onClick={onRemove}>
            <I n="x" />
          </Btn>
        )}
      </span>
    </div>
  );
}

function IntField({ value, min, max, unit, label, onChange }: { value: number; min: number; max: number; unit?: string; label: string; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Math.round(Number(text));
    const v = Number.isFinite(n) && text.trim() ? Math.min(max, Math.max(min, n)) : value;
    setText(String(v));
    if (v !== value) onChange(v);
  };
  return (
    <label className="input">
      <input
        className="v31-bare num"
        inputMode="numeric"
        aria-label={label}
        value={text}
        onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ""))}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
      />
      {unit && <span className="r f">{unit}</span>}
    </label>
  );
}

/** The destination folder: typed, or picked from the folders at the root. */
function FolderField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const root = useStorageLevel("");
  const commit = () => {
    const v = cleanFolder(text);
    setText(v);
    if (v !== value) onChange(v);
  };
  return (
    <div className="input pg-folderf">
      <span className="f mono">/</span>
      <input
        className="v31-bare mono"
        aria-label="Folder"
        placeholder="root"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
      />
      <Menu
        title="Folder"
        width={220}
        trigger={
          <button type="button" className="btn ic sm" aria-label="Pick a folder">
            <I n="down" />
          </button>
        }
      >
        <MenuItem icon="db" checked={value === ""} onSelect={() => onChange("")}>
          Root
        </MenuItem>
        <MenuSep />
        <MenuLabel>Folders</MenuLabel>
        {root.isPending ? (
          <div className="mi">
            <Sk w={110} />
          </div>
        ) : root.isError ? (
          <MenuItem icon="refresh" onSelect={() => void root.refetch()}>
            Couldn't load. Try again
          </MenuItem>
        ) : root.data.folders.length === 0 ? (
          <MenuItem icon="folder" dim disabled>
            No folders yet
          </MenuItem>
        ) : (
          root.data.folders.map((f) => (
            <MenuItem key={f.path} icon="folder" checked={value === f.path} onSelect={() => onChange(f.path)}>
              {f.name}
            </MenuItem>
          ))
        )}
      </Menu>
    </div>
  );
}
