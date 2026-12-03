"use client";

/**
 * The asset detail (H04, detail() in the prototype): preview, download and
 * the Deliver / Transform / Info tabs. A column on desktop, a panel on
 * tablet, a bottom sheet on phones (the shell's detail slot decides).
 * Videos also list their renditions, read from the video job queue.
 */
import { encodePath, getMediaType, useOpeninary } from "@openinary/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Skeleton } from "skullet/react";

import { useDashboard } from "../../adapter";
import { ROUTES } from "../nav";
import { Menu, MenuItem, MenuSep } from "../overlays";
import { Btn, I, Seg, Sk, Tag, TypeBadge } from "../primitives";
import { useSheetClose } from "../sheet";
import { useViewport } from "../viewport";
import { type Entry, parentOf, useAssetActions } from "./actions";
import { ConfirmModal, MoveModal, NameModal } from "./dialogs";
import { extOf, fmtDate, fmtDuration, fmtSize, renditionLabel } from "./format";
import { Thumb } from "./thumb";

type Tab = "deliver" | "transform" | "info";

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
}

export function AssetDetail({ path, onClose }: { path: string; onClose: () => void }) {
  const vp = useViewport();
  const closeSheet = useSheetClose();
  const { useSearchParam } = useDashboard();
  const [, setAsset] = useSearchParam("asset");
  const { apiBaseUrl, fetch, readOnly } = useOpeninary();
  const act = useAssetActions();
  const [tab, setTab] = useState<Tab>("deliver");
  const [dialog, setDialog] = useState<null | "rename" | "move" | "delete">(null);

  const name = path.split("/").pop() ?? path;
  const type = getMediaType(name) ?? "image";
  const entry: Entry = { path, name, kind: "file" };
  const url = act.urlOf(path);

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
  // While the metadata loads, sample values stand in under the skeletons.
  const m = meta.isLoading ? SAMPLE_META : meta.data;
  const sub = [type === "video" ? "Video" : "Image", m?.size != null ? fmtSize(m.size) : null, extOf(name).toUpperCase()]
    .filter(Boolean)
    .join(" / ");

  return (
    <Root className={vp === "desktop" ? "detail as-detail" : "detail sbody as-detail"} aria-label={`Details of ${name}`}>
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
      <div style={{ textAlign: "center", padding: "2px 0 0", minWidth: 0 }}>
        <div className="as-dname" title={name}>
          {name}
        </div>
        <Skeleton loading={meta.isLoading} id="asset-sub" label="Loading file details">
          <div className="mono f" style={{ fontSize: 11.5, marginTop: 2 }}>
            {sub}
          </div>
        </Skeleton>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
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
        className="full"
        label="Detail tabs"
        value={tab}
        onChange={setTab}
        options={[
          ["deliver", "Deliver"],
          ["transform", "Transform"],
          ["info", "Info"],
        ]}
      />
      {tab === "deliver" ? (
        <>
          <div className="card" style={{ padding: "14px 16px" }}>
            <b style={{ fontWeight: 500, display: "block", marginBottom: 10 }}>Delivery URL</b>
            <div className="code">{url ?? <Sk w="80%" />}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <Btn icon="copy" disabled={!url} onClick={() => act.copyUrls([path])}>
                Copy URL
              </Btn>
              {url && (
                <a className="btn" href={url} target="_blank" rel="noreferrer">
                  <I n="ext" />
                  Open
                </a>
              )}
            </div>
          </div>
          {type === "video" && <Renditions path={path} />}
        </>
      ) : tab === "transform" ? (
        <Playground path={path} type={type} />
      ) : (
        <div className="tray nohead">
          <div className="tb">
            <Skeleton loading={meta.isLoading} id="asset-info" label="Loading file details">
            <dl className="kv">
              <dt>Type</dt>
              <dd>
                <TypeBadge type={type === "video" ? "Video" : "Image"} />
              </dd>
              <dt>Size</dt>
              <dd className="num">{fmtSize(m?.size) || "Unknown"}</dd>
              <dt>Format</dt>
              <dd className="mono">{extOf(name).toUpperCase()}</dd>
              <dt>Uploaded</dt>
              <dd className="num">{fmtDate(m?.createdAt) || "Unknown"}</dd>
              {m?.updatedAt && m.updatedAt !== m.createdAt && (
                <>
                  <dt>Modified</dt>
                  <dd className="num">{fmtDate(m.updatedAt)}</dd>
                </>
              )}
              <dt>Path</dt>
              <dd className="mono as-path" title={path}>
                /{path}
                <button type="button" className="as-copy" aria-label="Copy path" onClick={() => act.copy(path, "ID")}>
                  <I n="copy" s="xs" />
                </button>
              </dd>
            </dl>
            </Skeleton>
          </div>
        </div>
      )}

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
    <div className="card" style={{ padding: "14px 16px" }}>
      <b style={{ fontWeight: 500, display: "block", marginBottom: 4 }}>Open in a playground</b>
      <p className="f" style={{ fontSize: 12, margin: "0 0 10px" }}>
        {video ? "Trim, resize and convert this video, then copy its URL." : "Resize, crop and convert this image, then copy its URL."}
      </p>
      <Link className="btn" href={`${video ? ROUTES.videos : ROUTES.images}?asset=${encodeURIComponent(path)}`}>
        <I n={video ? "video" : "image"} />
        {video ? "Open in Videos" : "Open in Images"}
      </Link>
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
    <div className="tray as-rend">
      <div className="th">
        <span>Rendition</span>
        <span>Status</span>
        <span className="r">Duration</span>
        <span className="r">Started</span>
      </div>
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
                <span className="trunc mono">{renditionLabel(j.params_json)}</span>
                <span>
                  <Tag c={color}>
                    {label}
                    {j.status === "processing" && j.progress > 0 ? ` ${Math.round(j.progress)}%` : ""}
                  </Tag>
                </span>
                <span className="r num q">{j.started_at && end ? fmtDuration(end - j.started_at) : ""}</span>
                <span className="r num q" title={j.started_at ? fmtDate(j.started_at) : undefined}>
                  {j.started_at ? ago(j.started_at, now) : "Not yet"}
                </span>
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
