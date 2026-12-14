"use client";

import { cx, FileName, fmtDate, fmtSize, I, mimeOf, Thumb, useDocumentTitle, useViewport } from "@openinary/dashboard";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/confirm-action";
import { Freshness, LoadingRows, NoData } from "@/components/fields";
import { adminFetch, adminUrl, orpc } from "@/utils/orpc";

/** GET /admin/users/:userId/buckets/:bucketId/storage - see worker/app.ts. */
type Level = {
  path: string;
  folders: { name: string; path: string }[];
  files: { name: string; path: string; size: number; mtime?: string }[];
};
type Row =
  | { kind: "folder"; name: string; path: string }
  | ({ kind: "file" } & Level["files"][number]);

// What a browser can draw by itself. psd is an image to the server but not
// to an <img>, so it falls through to the file icon.
const IMAGE = /\.(jpe?g|png|webp|avif|gif)$/i;
const VIDEO = /\.(mp4|mov|webm)$/i;

const encodePath = (filePath: string) => filePath.split("/").map(encodeURIComponent).join("/");

/**
 * One bucket, one directory level at a time, for moderation. Same header
 * breadcrumb and list as the web app's Assets page, read-only but for the
 * takedown. The current folder lives in ?path= so the back button walks up.
 */
function Browser() {
  const params = useParams<{ id: string; bucketId: string }>();
  const userId = String(params.id);
  const bucketId = String(params.bucketId);
  const path = useSearchParams().get("path") ?? "";
  const router = useRouter();
  const queryClient = useQueryClient();
  const mobile = useViewport() === "mobile";

  const base = `/admin/users/${userId}/buckets/${bucketId}`;
  const levelQuery = (folderPath: string) => ({
    queryKey: ["admin", "storage", userId, bucketId, folderPath],
    queryFn: () => adminFetch<Level>(`${base}/storage?path=${encodeURIComponent(folderPath)}`),
  });
  const { data, error, isFetching, dataUpdatedAt } = useQuery({
    ...levelQuery(path),
    // Stepping into a folder keeps the current one on screen, marked as
    // refreshing, rather than blanking the list between levels.
    placeholderData: keepPreviousData,
  });

  // The fiche that linked here is already cached; it names the bucket.
  const { data: account } = useQuery(orpc.admin.get.queryOptions({ input: { userId } }));
  const bucketName = account?.buckets.find((bucket) => bucket.id === bucketId)?.name ?? bucketId;
  useDocumentTitle(bucketName);

  const levelHref = (folderPath: string) =>
    `/users/${userId}/buckets/${bucketId}${folderPath ? `?path=${encodeURIComponent(folderPath)}` : ""}`;
  const fileUrl = (filePath: string, thumb = false) =>
    adminUrl(`${base}/file/${encodePath(filePath)}${thumb ? "?thumb=1" : ""}`);
  // Pointing at a folder is a good enough guess that it is about to be opened.
  const warm = (folderPath: string) => void queryClient.prefetchQuery(levelQuery(folderPath));

  const remove = async (filePath: string) => {
    // The same takedown the Takedown page performs, by "{bucketId}/{path}"
    // reference: original, cached variants and the storage credit included.
    await adminFetch("/admin/asset", {
      method: "DELETE",
      body: JSON.stringify({ ref: `${bucketId}/${filePath}` }),
    });
    toast.success("Asset removed");
    queryClient.invalidateQueries({ queryKey: ["admin", "storage", userId, bucketId] });
  };

  const crumbs = path ? path.split("/") : [];
  const rows: Row[] = data
    ? [
        ...data.folders.map((f) => ({ kind: "folder" as const, ...f })),
        ...data.files.map((f) => ({ kind: "file" as const, ...f })),
      ]
    : [];

  const open = (r: Row) =>
    r.kind === "folder" ? router.push(levelHref(r.path)) : window.open(fileUrl(r.path), "_blank", "noreferrer");

  const lead = (r: Row, lg?: boolean) =>
    r.kind === "folder" ? (
      <span className={cx("ficon as-fold", lg && "lg")}>
        <I n="folder" />
      </span>
    ) : (
      <span className={cx("thumb as-tw", lg && "lg")}>
        {VIDEO.test(r.name) ? (
          // The first frame off the original: the only video preview sure to exist.
          <video src={fileUrl(r.path)} preload="metadata" muted playsInline className="as-img in" />
        ) : (
          <Thumb src={IMAGE.test(r.name) ? fileUrl(r.path, true) : ""} type={IMAGE.test(r.name) ? "image" : "file"} />
        )}
      </span>
    );

  const del = (r: Row & { kind: "file" }) => (
    // biome-ignore lint/a11y/noStaticElementInteractions: stops the row's click
    <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <ConfirmAction
        label={`Delete ${r.name}`}
        trigger="ic ghost sm"
        icon="trash"
        destructive
        confirmWith={r.name}
        title="Remove this asset?"
        description={`Deletes ${r.name} from this bucket. There is no undo.`}
        consequences={[
          "The original file, so nothing can regenerate a derivative from it.",
          "Every cached transform of it, whatever size or format was requested.",
          "The freed storage is credited back to the account.",
        ]}
        confirmLabel="Delete asset"
        onConfirm={() => remove(r.path)}
      />
    </span>
  );

  const rowProps = (r: Row) => ({
    role: "button" as const,
    tabIndex: 0,
    "aria-label": r.kind === "folder" ? `Folder ${r.name}` : r.name,
    onClick: () => open(r),
    onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && e.target === e.currentTarget && open(r),
    onMouseEnter: r.kind === "folder" ? () => warm(r.path) : undefined,
    onFocus: r.kind === "folder" ? () => warm(r.path) : undefined,
  });

  const cols = "minmax(0,1fr) 104px 72px 116px 22px";
  let body: React.ReactNode;
  if (!data) body = <NoData error={error} rows={6} />;
  else if (!rows.length)
    body = (
      <div className="tray nohead">
        <div className="tb">
          <div className="as-empty">
            <span className="as-emark">
              <I n="folder" />
            </span>
            <b>This folder is empty</b>
          </div>
        </div>
      </div>
    );
  else if (mobile)
    body = (
      <div className="tray nohead mlist">
        <div className="tb">
          {rows.map((r) => (
            <div key={r.path} className="tr click mrow" {...rowProps(r)}>
              {lead(r, true)}
              <span className="two">
                {r.kind === "folder" ? <span className="trunc">{r.name}</span> : <FileName name={r.name} />}
                <span className="f trunc num">
                  {r.kind === "folder" ? "Folder" : [fmtSize(r.size), fmtDate(r.mtime)].filter(Boolean).join(" · ")}
                </span>
              </span>
              {r.kind === "file" && del(r)}
            </div>
          ))}
        </div>
      </div>
    );
  else
    body = (
      <div className="tray alist lv3">
        <div className="th" style={{ gridTemplateColumns: cols }}>
          <span>Name</span>
          <span>Type</span>
          <span>Size</span>
          <span>Uploaded</span>
          <span />
        </div>
        <div className="tb">
          {rows.map((r) => (
            <div key={r.path} className="tr click" style={{ gridTemplateColumns: cols }} {...rowProps(r)}>
              <span className="as-cell">
                {lead(r)}
                {r.kind === "folder" ? <span className="trunc">{r.name}</span> : <FileName name={r.name} />}
              </span>
              <span className="as-cell">
                <span className="mono f trunc">{r.kind === "folder" ? "Folder" : mimeOf(r.name)}</span>
              </span>
              <span className="as-cell">
                <span className="q num">{r.kind === "file" ? fmtSize(r.size) : ""}</span>
              </span>
              <span className="as-cell">
                <span className="q num trunc">{r.kind === "file" ? fmtDate(r.mtime) : ""}</span>
              </span>
              <span className="as-cell">{r.kind === "file" && del(r)}</span>
            </div>
          ))}
        </div>
      </div>
    );

  return (
    <div className="page">
      {/* The web Assets header: the bucket, then each folder, as a breadcrumb title. */}
      <div className="ph">
        <h1 style={{ minWidth: 0 }}>
          <I n="db" />
          {crumbs.length ? (
            <Link href={levelHref("")} className="q as-crumb" onMouseEnter={() => warm("")}>
              {bucketName}
            </Link>
          ) : (
            bucketName
          )}
          {crumbs.map((c, i) => {
            const p = crumbs.slice(0, i + 1).join("/");
            return (
              <span key={p} style={{ display: "contents" }}>
                <span className="f" style={{ display: "inline-flex" }}>
                  <I n="right" s="s" />
                </span>
                {i === crumbs.length - 1 ? (
                  <span className="trunc" aria-current="page">
                    {c}
                  </span>
                ) : (
                  <Link href={levelHref(p)} className="q as-crumb trunc" onMouseEnter={() => warm(p)}>
                    {c}
                  </Link>
                )}
              </span>
            );
          })}
        </h1>
        <div className="acts">
          <Freshness isFetching={isFetching} updatedAt={dataUpdatedAt} />
        </div>
      </div>
      {body}
    </div>
  );
}

// useSearchParams needs a Suspense boundary above it or the static build
// bails on the whole page.
export default function BucketPage() {
  return (
    <Suspense fallback={<LoadingRows rows={6} />}>
      <Browser />
    </Suspense>
  );
}
