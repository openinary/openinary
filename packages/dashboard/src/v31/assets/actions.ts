"use client";

/**
 * What the Assets screen does to files and folders, on the media API both
 * products serve (/storage, /upload/createfolder, /download, /download-zip).
 * Every write refetches the storage listings once it lands.
 */
import { dashboardThumbSegment } from "@openinary/core/url/dashboard-thumbs";
import { encodePath, invalidateStorage, toAbsoluteUrl, useOpeninary } from "@openinary/ui";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { carryThumbs } from "./thumb";
import { zipStore } from "./zip";

export type Kind = "file" | "folder";
export interface Entry {
  path: string;
  name: string;
  kind: Kind;
}

export const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "3 assets, 1 folder" */
export function describe(entries: { kind: Kind }[]) {
  const nf = entries.filter((e) => e.kind === "folder").length;
  const na = entries.length - nf;
  return [na ? plural(na, "asset") : "", nf ? plural(nf, "folder") : ""].filter(Boolean).join(", ");
}

async function failure(res: Response, fallback: string) {
  const body = await res.json().catch(() => null);
  return new Error(body?.message || body?.error || fallback);
}

function save(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function useAssetActions() {
  const { apiBaseUrl, transformBaseUrl, fetch } = useOpeninary();
  const qc = useQueryClient();
  const refresh = () => invalidateStorage(qc);

  const urlOf = (path: string) =>
    transformBaseUrl === null ? null : toAbsoluteUrl(`${transformBaseUrl}/t/${encodePath(path)}`);
  const thumbOf = (path: string, type: "image" | "video", size: "preview" | "square" = "preview") =>
    transformBaseUrl === null ? "" : `${transformBaseUrl}/t/${dashboardThumbSegment(type, size)}/${encodePath(path)}`;

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.error(`Couldn't copy the ${what.toLowerCase()}`);
    }
  };

  const copyUrls = (paths: string[]) => {
    const urls = paths.map(urlOf).filter((u): u is string => !!u);
    if (urls.length) copy(urls.join("\n"), urls.length > 1 ? `${urls.length} URLs` : "URL");
  };

  const downloadFile = (path: string, name: string) => {
    save(`${apiBaseUrl}/download/${encodePath(path)}`, name);
  };

  /** Every file under these entries, folders walked level by level. */
  const filesUnder = async (entries: Entry[]) => {
    const out: { path: string; rel: string }[] = [];
    const walk = async (dir: string, rel: string) => {
      const res = await fetch(`${apiBaseUrl}/storage?path=${encodeURIComponent(dir)}`);
      if (!res.ok) throw await failure(res, `Couldn't list "${dir}"`);
      const level: { folders: { name: string; path: string }[]; files: { name: string; path: string }[] } =
        await res.json();
      for (const f of level.files) out.push({ path: f.path, rel: `${rel}${f.name}` });
      for (const d of level.folders) await walk(d.path, `${rel}${d.name}/`);
    };
    for (const e of entries) {
      if (e.kind === "file") out.push({ path: e.path, rel: e.name });
      else await walk(e.path, `${e.name}/`);
    }
    return out;
  };

  /** One file downloads as itself; anything else as a .zip (the server's, or one built here). */
  const download = async (entries: Entry[]) => {
    if (entries.length === 1 && entries[0].kind === "file") return downloadFile(entries[0].path, entries[0].name);
    const name = entries.length === 1 ? `${entries[0].name}.zip` : "assets.zip";
    const run = async () => {
      // Cloud has no /download-zip, and its 404 carries no CORS headers, so
      // the request throws there: both mean "build the .zip here".
      const res = await fetch(`${apiBaseUrl}/download-zip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: entries.map((e) => ({ path: e.path, kind: e.kind })) }),
      }).catch(() => null);
      let blob: Blob;
      if (res?.ok) blob = await res.blob();
      else if (!res || res.status === 404 || res.status === 405) {
        const files = await filesUnder(entries);
        const data = [];
        for (const f of files) {
          const r = await fetch(`${apiBaseUrl}/download/${encodePath(f.path)}`);
          if (!r.ok) throw await failure(r, `Couldn't download "${f.rel}"`);
          data.push({ name: f.rel, data: new Uint8Array(await r.arrayBuffer()) });
        }
        blob = zipStore(data);
      } else throw await failure(res, "Couldn't build the .zip");
      const href = URL.createObjectURL(blob);
      save(href, name);
      setTimeout(() => URL.revokeObjectURL(href), 10_000);
    };
    await toast
      .promise(run(), {
        loading: `Zipping ${describe(entries)}…`,
        success: `Downloading ${name}`,
        error: (e) => (e instanceof Error ? e.message : "Couldn't build the .zip"),
      })
      .unwrap()
      .catch(() => {});
  };

  /** Resolves to the new path, or null when it failed (a toast says why). */
  const rename = async (entry: Entry, newName: string): Promise<string | null> => {
    const run = async () => {
      const res = await fetch(`${apiBaseUrl}/storage/${encodePath(entry.path)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName }),
      });
      if (!res.ok) throw await failure(res, `Couldn't rename "${entry.name}"`);
      const body = await res.json().catch(() => null);
      const dir = parentOf(entry.path);
      const path = (body?.path as string | undefined) ?? (dir ? `${dir}/${newName}` : newName);
      carryThumbs(entry.path, path);
      return path;
    };
    try {
      const path = await toast
        .promise(run(), {
          loading: `Renaming "${entry.name}"…`,
          success: `Renamed to "${newName}"`,
          error: (e) => (e instanceof Error ? e.message : "Rename failed"),
        })
        .unwrap();
      await refresh();
      return path;
    } catch {
      return null;
    }
  };

  /** Settles every entry; true when all of them made it. */
  const bulk = async (
    entries: Entry[],
    one: (e: Entry) => Promise<Response>,
    words: { doing: string; done: (what: string) => string; verb: string; past: string },
  ) => {
    const run = async () => {
      const results = await Promise.allSettled(
        entries.map(async (e) => {
          const res = await one(e);
          if (!res.ok) throw await failure(res, `Couldn't ${words.verb} "${e.name}"`);
        }),
      );
      const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
      if (failed.length === entries.length && entries.length === 1) throw failed[0].reason;
      if (failed.length) throw new Error(`${failed.length} of ${entries.length} couldn't be ${words.past}`);
    };
    try {
      await toast
        .promise(run(), {
          loading: `${words.doing} ${describe(entries)}…`,
          success: words.done(describe(entries)),
          error: (e) => (e instanceof Error ? e.message : "Something went wrong"),
        })
        .unwrap();
      return true;
    } catch {
      return false;
    } finally {
      await refresh();
    }
  };

  const move = (entries: Entry[], destination: string) =>
    bulk(
      entries,
      async (e) => {
        const res = await fetch(`${apiBaseUrl}/storage/${encodePath(e.path)}/move`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ destination }),
        });
        const body = res.ok ? await res.clone().json().catch(() => null) : null;
        if (res.ok) carryThumbs(e.path, body?.path ?? [destination, e.name].filter(Boolean).join("/"));
        return res;
      },
      { doing: "Moving", done: (d) => `Moved ${d} to ${destination || "All assets"}`, verb: "move", past: "moved" },
    );

  const remove = (entries: Entry[]) =>
    bulk(entries, (e) => fetch(`${apiBaseUrl}/storage/${encodePath(e.path)}`, { method: "DELETE" }), {
      doing: "Deleting",
      done: (d) => `Deleted ${d}`,
      verb: "delete",
      past: "deleted",
    });

  /** Resolves to the folder's path, or throws with the server's reason. */
  const createFolder = async (parent: string, name: string) => {
    const form = new FormData();
    form.append("folder", [parent, name].filter(Boolean).join("/"));
    const res = await fetch(`${apiBaseUrl}/upload/createfolder`, { method: "POST", body: form });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) throw new Error(body?.error || body?.message || "Couldn't create the folder");
    await refresh();
    toast.success(`Folder "${name}" created`);
    return [parent, name].filter(Boolean).join("/");
  };

  return { urlOf, thumbOf, copy, copyUrls, downloadFile, download, rename, move, remove, createFolder, refresh };
}

export type AssetActions = ReturnType<typeof useAssetActions>;
