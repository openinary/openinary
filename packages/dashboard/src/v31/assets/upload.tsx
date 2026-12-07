"use client";

/**
 * Upload files (H23): drop or browse, one request per file so each has its
 * own progress, three at a time. The queue lives with the Assets page, so
 * closing the dialog does not stop it.
 */
import { DEFAULT_ACCEPT, formatFileSize, invalidateStorage, useOpeninary, validateFile } from "@openinary/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { useDashboard } from "../../adapter";
import { ROUTES } from "../nav";
import { Modal } from "../overlays";
import { Badge, Btn, cx, I, Meter } from "../primitives";

export interface UploadItem {
  id: string;
  file: File;
  folder: string;
  status: "wait" | "up" | "done" | "fail";
  progress: number;
  error?: string;
  preview?: string;
}

const CONCURRENCY = 3;
const ACCEPTED = "JPG, PNG, WebP, AVIF, GIF, HEIC, PSD, MP4, MOV or WebM";
const ACCEPT_ATTR = [...new Set(Object.values(DEFAULT_ACCEPT).flat())].join(",");

function rejectReason(file: File) {
  if (!validateFile(file, DEFAULT_ACCEPT, Number.POSITIVE_INFINITY)) return null;
  const ext = file.name.includes(".") ? file.name.split(".").pop()!.toUpperCase() : "This file type";
  return `${ext} isn’t accepted. Use ${ACCEPTED}.`;
}

export function useUploads() {
  const { apiBaseUrl } = useOpeninary();
  const qc = useQueryClient();
  const [items, setItems] = useState<UploadItem[]>([]);
  const xhrs = useRef(new Map<string, XMLHttpRequest>());
  const running = useRef(0);
  const queue = useRef<UploadItem[]>([]);

  const patch = useCallback((id: string, p: Partial<UploadItem>) => {
    setItems((all) => all.map((u) => (u.id === id ? { ...u, ...p } : u)));
  }, []);

  const send = useCallback(
    (u: UploadItem, attempt = 1): Promise<void> =>
      new Promise((resolve) => {
        const form = new FormData();
        if (u.folder) form.append("folder", u.folder);
        form.append("files", u.file, u.file.name);
        const xhr = new XMLHttpRequest();
        xhrs.current.set(u.id, xhr);
        xhr.open("POST", `${apiBaseUrl}/upload`);
        xhr.withCredentials = true;
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) patch(u.id, { progress: Math.min(99, Math.round((e.loaded / e.total) * 100)) });
        };
        const done = (p: Partial<UploadItem>) => {
          xhrs.current.delete(u.id);
          patch(u.id, p);
          resolve();
        };
        xhr.onload = () => {
          let body: { success?: boolean; errors?: { error?: string }[]; error?: string; message?: string } | null = null;
          try {
            body = JSON.parse(xhr.responseText);
          } catch {}
          // The public rate limit: wait as long as the server says, then try again.
          if (xhr.status === 429 && attempt < 4) {
            xhrs.current.delete(u.id);
            const wait = Number(xhr.getResponseHeader("Retry-After")) || 5;
            setTimeout(() => send(u, attempt + 1).then(resolve), Math.min(60, Math.max(1, wait)) * 1000);
            return;
          }
          const failed = body?.errors?.[0]?.error;
          if (xhr.status >= 200 && xhr.status < 300 && body?.success && !failed) done({ status: "done", progress: 100 });
          else
            done({
              status: "fail",
              error: failed || body?.error || body?.message || `Upload failed (HTTP ${xhr.status})`,
            });
        };
        xhr.onerror = () => done({ status: "fail", error: "Network error. Check your connection and try again." });
        xhr.onabort = () => done({ status: "fail", error: "Cancelled" });
        patch(u.id, { status: "up", progress: 0 });
        xhr.send(form);
      }),
    [apiBaseUrl, patch],
  );

  const pump = useCallback(() => {
    while (running.current < CONCURRENCY && queue.current.length) {
      const next = queue.current.shift()!;
      running.current++;
      send(next).finally(() => {
        running.current--;
        if (!running.current && !queue.current.length) invalidateStorage(qc);
        pump();
      });
    }
  }, [send, qc]);

  const add = useCallback(
    (files: File[], folder: string) => {
      const next = files
        .filter((f) => f.name !== ".DS_Store")
        .map((file): UploadItem => {
          const error = rejectReason(file);
          return {
            id: Math.random().toString(36).slice(2),
            file,
            folder,
            status: error ? "fail" : "wait",
            progress: 0,
            error: error ?? undefined,
            preview: !error && file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
          };
        });
      setItems((all) => [...all, ...next]);
      queue.current.push(...next.filter((u) => u.status === "wait"));
      pump();
    },
    [pump],
  );

  const revoke = (list: UploadItem[]) => {
    for (const u of list) if (u.preview) URL.revokeObjectURL(u.preview);
  };
  const remove = (id: string) =>
    setItems((all) => {
      revoke(all.filter((u) => u.id === id));
      return all.filter((u) => u.id !== id);
    });
  const cancelAll = () => {
    queue.current = [];
    for (const x of xhrs.current.values()) x.abort();
    setItems((all) => {
      revoke(all);
      return [];
    });
  };
  /** Forget finished uploads (Upload more, or closing a finished batch). */
  const clearFinished = () =>
    setItems((all) => {
      revoke(all.filter((u) => u.status === "done" || u.status === "fail"));
      return all.filter((u) => u.status === "wait" || u.status === "up");
    });

  useEffect(
    () => () => {
      for (const x of xhrs.current.values()) x.abort();
    },
    [],
  );

  const active = items.filter((u) => u.status === "wait" || u.status === "up").length;
  return { items, active, add, remove, cancelAll, clearFinished };
}
export type Uploads = ReturnType<typeof useUploads>;

function Dest({ folder }: { folder: string }) {
  return (
    <span className="dest">
      To
      <span className="dk">
        <I n="folder" s="xs" />
        All assets
      </span>
      {folder.split("/").filter(Boolean).map((p, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: path segments are positional
        <span key={i} style={{ display: "contents" }}>
          <span className="f">/</span>
          <span className="trunc" style={{ maxWidth: 200 }}>
            {p}
          </span>
        </span>
      ))}
    </span>
  );
}

function Row({ u, onRemove }: { u: UploadItem; onRemove: () => void }) {
  const video = u.file.type.startsWith("video/");
  return (
    <div className="urow">
      {u.preview ? (
        <img className="thumb" src={u.preview} alt="" />
      ) : (
        <span className="ficon">
          <I n={video ? "film" : "file"} s="s" />
        </span>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="trunc" title={u.file.name}>
          {u.file.name}
        </div>
        <div style={{ fontSize: 12 }}>
          {u.status === "fail" ? (
            <span style={{ color: "var(--red)" }}>{u.error}</span>
          ) : u.status === "up" ? (
            <span style={{ display: "block", marginTop: 5 }}>
              <Meter p={u.progress} color="var(--acc)" />
            </span>
          ) : (
            <span className="f">{formatFileSize(u.file.size)}</span>
          )}
        </div>
      </div>
      {u.status === "done" ? (
        <Badge sq="var(--green)">Uploaded</Badge>
      ) : u.status === "wait" ? (
        <span className="f" style={{ fontSize: 12 }}>
          Waiting
        </span>
      ) : u.status === "fail" ? (
        <Btn v="sm ghost" onClick={onRemove}>
          Remove
        </Btn>
      ) : (
        <span className="f num" style={{ fontSize: 12 }}>
          {u.progress}%
        </span>
      )}
    </div>
  );
}

export function UploadModal({
  open,
  onOpenChange,
  folder,
  uploads,
  onView,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where new files go: the folder open in Assets. */
  folder: string;
  uploads: Uploads;
  /** "View in Assets": show the folder the last batch went to. */
  onView: (folder: string) => void;
}) {
  const { Link } = useDashboard();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const { items, active } = uploads;
  const done = items.filter((u) => u.status === "done").length;
  const failed = items.filter((u) => u.status === "fail");
  const step = !items.length ? "empty" : active ? "uploading" : "done";
  const left = items
    .filter((u) => u.status === "wait" || u.status === "up")
    .reduce((s, u) => s + u.file.size * (1 - u.progress / 100), 0);
  const dest = items.length ? items[items.length - 1].folder : folder;

  const pick = (files: FileList | null) => {
    if (files?.length) uploads.add([...files], folder);
  };
  const drop = (small?: boolean) => (
    <button
      type="button"
      className={cx("drop", small && "small", over && "as-over")}
      onClick={() => input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        pick(e.dataTransfer.files);
      }}
    >
      <I n="upload" s={small ? "s" : "l"} />
      <span>
        {small ? (
          <b>Add more files</b>
        ) : (
          <>
            <b>
              Drop files here or <u>browse</u>
            </b>
            <span className="f">Images and videos</span>
          </>
        )}
      </span>
    </button>
  );
  const close = () => {
    if (step === "done") uploads.clearFinished();
    onOpenChange(false);
  };
  const list = (
    <div className="ulist">
      {[...failed, ...items.filter((u) => u.status !== "fail")].map((u) => (
        <Row key={u.id} u={u} onRemove={() => uploads.remove(u.id)} />
      ))}
    </div>
  );

  const title =
    step === "empty"
      ? "Upload files"
      : step === "uploading"
        ? `Uploading ${items.length} file${items.length === 1 ? "" : "s"}`
        : failed.length
          ? `${done} of ${items.length} files uploaded`
          : `${done} file${done === 1 ? "" : "s"} uploaded`;

  return (
    <Modal
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title={title}
      width={500}
      desc={
        step === "uploading" ? (
          <span className="dest">
            <Dest folder={dest} />
            <span className="f">·</span>
            {done} of {items.length} done
            <span className="f">·</span>
            {formatFileSize(Math.round(left))} left
          </span>
        ) : (
          <Dest folder={dest} />
        )
      }
      foot={
        step === "empty" ? (
          <>
            <Btn onClick={close}>Cancel</Btn>
            <Btn v="pri" onClick={() => input.current?.click()}>
              Upload
            </Btn>
          </>
        ) : step === "uploading" ? (
          <>
            <span className="f" style={{ fontSize: 12, marginRight: "auto" }}>
              Uploads continue if you close this window.
            </span>
            <Btn onClick={uploads.cancelAll}>Cancel all</Btn>
            <Btn onClick={() => onOpenChange(false)}>Hide</Btn>
          </>
        ) : (
          <>
            <Btn style={{ marginRight: "auto" }} onClick={uploads.clearFinished}>
              Upload more
            </Btn>
            <Btn onClick={close}>Close</Btn>
            <Btn
              v="pri"
              onClick={() => {
                close();
                onView(dest);
              }}
            >
              View in Assets
            </Btn>
          </>
        )
      }
    >
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={ACCEPT_ATTR}
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = "";
        }}
      />
      {step === "empty" ? (
        <>
          {drop()}
          <div className="hint">
            <I n="bot" s="s" />
            <span>Lots of files? Ask your agent.</span>
            <Link className="btn sm ghost" href={ROUTES.integrate} onClick={() => onOpenChange(false)}>
              Connect an agent
            </Link>
          </div>
        </>
      ) : step === "uploading" ? (
        <>
          {drop(true)}
          {list}
        </>
      ) : (
        <>
          {failed.length > 0 && (
            <div className="callout" style={{ alignItems: "center", borderColor: "var(--red-line)", background: "var(--red-soft)", margin: 0 }}>
              <I n="alert" className="as-red" />
              <div style={{ fontSize: 12 }}>
                <b style={{ color: "var(--red)" }}>
                  {failed.length === 1 ? "1 file couldn’t be uploaded" : `${failed.length} files couldn’t be uploaded`}
                </b>
              </div>
            </div>
          )}
          {list}
        </>
      )}
    </Modal>
  );
}
