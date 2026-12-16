import icon from "../../public/icon.svg?url";
import { askSignup } from "./signup";
import { active, CLIP_POSTER, files, folders, procedures, record, session, type DemoFile } from "./workspace";

/**
 * Stands where the network is. Every request the dashboard makes to its
 * server is answered from demo/workspace.ts, and every delivery URL an <img>
 * or <video> asks for is pointed at the sample file behind it. Nothing
 * reaches cdn.openinary.dev: the URLs on screen are right, and never called.
 */
const SERVER = process.env.NEXT_PUBLIC_SERVER_URL!;
const SORRY = "This needs your own workspace.";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const refuse = (message: string, status = 400) => json({ error: message, message }, status);
/** An action the demo can't do: the popup offers an account, the screen behind it gets a plain refusal. */
const needsAccount = (call: string) => {
  askSignup(call);
  return refuse(SORRY, 403);
};
const isVideo = (path: string) => /\.(mp4|mov|webm)$/i.test(path);
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
const join = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);
const under = (dir: string) => (f: { path: string }) => !dir || f.path.startsWith(`${dir}/`);

/** Renditions the Videos playground encoded here, by "segment/path". */
const renditions = new Map<string, { src: string; size: number }>();

const here = () => files[active().id]!;
const dirs = () => folders[active().id]!;

export function level(path: string) {
  const names = new Set<string>();
  for (const p of [...dirs(), ...here().filter(under(path)).map((f) => dirOf(f.path))]) {
    const rest = path ? (p.startsWith(`${path}/`) ? p.slice(path.length + 1) : "") : p;
    if (rest) names.add(rest.split("/")[0]!);
  }
  return {
    path,
    folders: [...names].sort().map((name) => ({ name, path: join(path, name) })),
    files: here()
      .filter((f) => dirOf(f.path) === path)
      .map(({ path: at, size, mtime }) => ({ id: at, name: nameOf(at), path: at, type: isVideo(at) ? "video" : "image", size, mtime })),
  };
}

/** Moves a file, or a folder and everything in it. False when nothing is there. */
export function relocate(from: string, to: string) {
  const hit = here().filter((f) => f.path === from || f.path.startsWith(`${from}/`));
  const isFolder = dirs().has(from);
  for (const f of hit) f.path = to + f.path.slice(from.length);
  for (const d of [...dirs()])
    if (d === from || d.startsWith(`${from}/`)) {
      dirs().delete(d);
      dirs().add(to + d.slice(from.length));
    }
  return hit.length > 0 || isFolder;
}

export function remove(path: string) {
  const before = here().length;
  files[active().id] = here().filter((f) => f.path !== path && !f.path.startsWith(`${path}/`));
  for (const d of [...dirs()]) if (d === path || d.startsWith(`${path}/`)) dirs().delete(d);
  return here().length < before;
}

export const makeFolder = (path: string) => void dirs().add(path);

const exists = (path: string) => dirs().has(path) || here().some((f) => f.path === path || f.path.startsWith(`${path}/`));
const me = { name: session.user.name, kind: "user" } as const;

function upload(form: FormData) {
  const dir = String(form.get("folder") ?? "");
  if (dir) makeFolder(dir);
  for (const f of form.getAll("files")) {
    if (!(f instanceof File)) continue;
    const path = join(dir, f.name);
    remove(path);
    here().push({ path, src: URL.createObjectURL(f), size: f.size, mtime: new Date().toISOString() });
    record(me, "upload", path);
  }
  return { success: true, files: [] };
}

/** The local file behind a delivery URL, or null for a URL that isn't one. */
export function mediaSrc(url: string): string | null {
  const m = url.startsWith(SERVER) && /^\/b\/([^/]+)\/t\/(.+)$/.exec(decodeURIComponent(url.slice(SERVER.length).split(/[?#]/)[0]!));
  if (!m) return null;
  const rest = m[2]!;
  const made = renditions.get(rest);
  if (made) return made.src;
  const all = files[m[1]!] ?? [];
  // The path as it is, or after its transform segment. The longest match is the file.
  const hit = all.filter((f: DemoFile) => rest === f.path || rest.endsWith(`/${f.path}`)).sort((a, b) => b.path.length - a.path.length)[0];
  if (!hit) return null;
  // A picture of a video: the clip's poster (an uploaded one has none, and shows its icon).
  return isVideo(hit.path) && /^(?:[^/]*,)?(?:t_|f_(?!mp4|webm))/.test(rest) ? (hit.src.startsWith("blob:") ? null : CLIP_POSTER) : hit.src;
}

async function storage(method: string, path: string, url: URL, body: BodyInit | null | undefined): Promise<Response> {
  const list = () => (url.searchParams.get("paths") ?? "").split(",").filter(Boolean);
  if (path === "") return json(level(url.searchParams.get("path") ?? ""));
  if (path === "recent") {
    const all = [...here()].sort((a, b) => b.mtime.localeCompare(a.mtime));
    const week = all.filter((f) => Date.now() - Date.parse(f.mtime) < 7 * 86_400_000).length;
    return json({ files: all.slice(0, 5).map((f) => ({ ...f, name: nameOf(f.path) })), week, total: active().storageFileCount, size: active().storageBytes, truncated: false });
  }
  if (path === "folder-summaries")
    return json({
      summaries: Object.fromEntries(
        list().map((dir) => {
          const l = level(dir);
          return [dir, { itemCount: l.files.length + l.folders.length, truncated: false, previewItems: l.files.slice(0, 4).map(({ path: at, type }) => ({ path: at, type })) }];
        }),
      ),
    });
  if (path === "thumbnails-missing") return json({ missing: [] });
  if (path === "folders") return json({ folders: [...dirs()] });
  if (path === "stats" || path === "stats/recalculate") {
    const b = active();
    return json({ storage: { size: b.storageBytes, fileCount: b.storageFileCount }, cache: { size: b.cacheBytes, fileCount: b.cacheFileCount }, updatedAt: b.statsUpdatedAt });
  }
  const [, at, action] = /^(.*?)(?:\/(metadata|move|copy|thumbnail|rendition))?$/.exec(path)!;
  const file = here().find((f) => f.path === at);
  if (method === "GET") return file ? json({ size: file.size, createdAt: file.mtime, updatedAt: file.mtime }) : refuse("File not found", 404);
  if (!exists(at!)) return refuse("File not found", 404);
  if (method === "DELETE") {
    remove(at!);
    record(me, "delete", at!);
    return json({ success: true, message: "Asset deleted successfully", details: { jobsDeleted: 0, localCacheFilesDeleted: 0, cloudCacheFilesDeleted: 0 } });
  }
  if (action === "thumbnail") return json({ success: true });
  if (action === "rendition" && body instanceof FormData) {
    const video = body.get("video") as File;
    renditions.set(`${body.get("segment")}/${at}`, { src: URL.createObjectURL(video), size: video.size });
    return json({ success: true, size: video.size });
  }
  if (action === "copy" && file) {
    const copy = at!.replace(/(\.\w+)$/, " copy$1");
    here().push({ ...file, path: copy, mtime: new Date().toISOString() });
    return json({ success: true, path: copy });
  }
  const input = JSON.parse(typeof body === "string" ? body : "{}") as { name?: string; destination?: string };
  const to = action === "move" ? join(input.destination ?? "", nameOf(at!)) : join(dirOf(at!), (input.name ?? "").trim());
  if (to !== at && exists(to)) return refuse("A file or folder with that name already exists", 409);
  relocate(at!, to);
  record(me, action === "move" ? "move" : "rename", to);
  return json({ success: true, path: to });
}

async function answer(method: string, url: URL, body: BodyInit | null | undefined): Promise<Response> {
  const path = decodeURIComponent(url.pathname);
  if (path.startsWith("/api/rpc/")) {
    const [router, name] = path.slice(9).split("/") as [keyof typeof procedures, string];
    const run = (procedures[router] as Record<string, (input: unknown) => unknown> | undefined)?.[name];
    if (!run) {
      askSignup(`${router}.${name}`);
      return json({ json: { defined: false, code: "FORBIDDEN", status: 403, message: SORRY } }, 403);
    }
    const input = typeof body === "string" && body ? (JSON.parse(body) as { json?: unknown }).json : undefined;
    return json({ json: run(input) });
  }
  if (path.startsWith("/api/auth/")) {
    const call = path.slice(10);
    if (call === "get-session") return json(session);
    if (call === "list-accounts") return json([]);
    if (call === "update-user") {
      session.user = { ...session.user, ...JSON.parse(String(body ?? "{}")) };
      return json({ status: true });
    }
    return method === "GET" ? refuse(SORRY, 403) : needsAccount(`auth.${call}`);
  }
  if (path === "/storage" || path.startsWith("/storage/")) return storage(method, path.slice(9), url, body);
  if (path === "/upload/createfolder" && body instanceof FormData) {
    const folder = String(body.get("folder") ?? "");
    makeFolder(folder);
    record(me, "folder.create", folder);
    return json({ success: true, folder });
  }
  if (path.startsWith("/queue/")) return json({ jobs: [] });
  if (path.startsWith("/video-status/")) {
    const size = path.endsWith("/size");
    const made = renditions.get(path.slice(14).replace(/\/size$/, ""));
    return made ? json(size ? { size: made.size } : { status: "completed", progress: 100 }) : refuse("No rendition yet", 404);
  }
  // As on Cloud: the dashboard then builds the .zip itself.
  if (path === "/download-zip") return refuse("Not found", 404);
  if ((method !== "GET" && method !== "HEAD") || path.endsWith(".csv")) return needsAccount(path);
  const src = path.startsWith("/download/") ? here().find((f) => f.path === path.slice(10))?.src : mediaSrc(url.href);
  return src ? realFetch(src) : refuse(SORRY, 404);
}

const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const request = input instanceof Request ? input : null;
  const url = new URL(request?.url ?? String(input), location.href);
  if (url.origin !== new URL(SERVER).origin) return realFetch(input, init);
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  const body = init?.body ?? (request && method !== "GET" ? await request.text() : undefined);
  // Long enough for the skeletons to be skeletons, short enough to feel local.
  await new Promise((r) => setTimeout(r, 60));
  return answer(method, url, body);
};

/** An address that only means something in here: a delivery URL, an invitation, a line of the log. /mcp is a real one. */
const onlyHere = (url: string) => (url.startsWith(`${SERVER}/`) && !url.startsWith(`${SERVER}/mcp`)) || url.startsWith(`${location.origin}/`);

const clipboard = navigator.clipboard as Clipboard | undefined;
if (clipboard) {
  const writeText = clipboard.writeText.bind(clipboard);
  clipboard.writeText = async (text) => {
    // Code too, when the link is inside it.
    if (!onlyHere(text) && !text.includes(`${SERVER}/b/`)) return writeText(text);
    askSignup("copy-url");
    throw new Error(SORRY);
  };
  // The invitation links, whose text is still loading at the click.
  clipboard.write = async ([item]) => clipboard.writeText(await (await item!.getType("text/plain")).text());
}

const open = window.open.bind(window);
window.open = (url, ...rest) => {
  if (!onlyHere(new URL(url ?? "", location.href).href)) return open(url, ...rest);
  askSignup("open-url");
  return null;
};

// Same for the links. A download is the sample file itself, and the app's own pages open in its router.
const follow = (e: MouseEvent) => {
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a?.href || !onlyHere(a.href)) return;
  if (a.hasAttribute("download") || a.pathname.startsWith("/download/")) {
    const path = decodeURIComponent(a.pathname.slice(10));
    const file = a.pathname.startsWith("/download/") && here().find((f) => f.path === path);
    if (file) {
      a.download = nameOf(path);
      a.href = file.src;
    }
  } else if (a.target === "_blank" || e.button === 1 || e.metaKey || e.ctrlKey || e.shiftKey) {
    e.preventDefault();
    e.stopPropagation();
    askSignup("open-url");
  }
};
addEventListener("click", follow, true);
addEventListener("auxclick", follow, true);

/** The one XMLHttpRequest in the app is the uploader's: same answer, with progress. */
class DemoUpload {
  upload: { onprogress?: (e: Pick<ProgressEvent, "lengthComputable" | "loaded" | "total">) => void } = {};
  onload?: () => void;
  onabort?: () => void;
  status = 0;
  responseText = "";
  withCredentials = false;
  private timer = 0;
  open() {}
  setRequestHeader() {}
  getResponseHeader = () => null;
  send(form: FormData) {
    let loaded = 0;
    this.timer = window.setInterval(() => {
      loaded += 20;
      this.upload.onprogress?.({ lengthComputable: true, loaded, total: 100 });
      if (loaded < 100) return;
      clearInterval(this.timer);
      this.status = 200;
      this.responseText = JSON.stringify(upload(form));
      this.onload?.();
    }, 90);
  }
  abort() {
    clearInterval(this.timer);
    this.onabort?.();
  }
}
window.XMLHttpRequest = DemoUpload as unknown as typeof XMLHttpRequest;

// React sets src as an attribute, `new Image()` as a property: both land on the sample file.
// The app's own mark is at its root, and the demo lives under /demo.
const local = (value: string) => (value === "/icon.svg" ? icon : (mediaSrc(value) ?? (value.startsWith(SERVER) ? "data:," : value)));
const setAttribute = Element.prototype.setAttribute;
Element.prototype.setAttribute = function (name, value) {
  setAttribute.call(this, name, name === "src" && (this instanceof HTMLImageElement || this instanceof HTMLMediaElement) ? local(String(value)) : value);
};
for (const proto of [HTMLImageElement.prototype, HTMLMediaElement.prototype]) {
  const src = Object.getOwnPropertyDescriptor(proto, "src")!;
  Object.defineProperty(proto, "src", {
    ...src,
    set(value: string) {
      src.set!.call(this, local(String(value)));
    },
  });
}

// The site around the demo has its own cookies (who is signed in, for one): read nothing, write nothing.
Object.defineProperty(document, "cookie", { get: () => "signed_in=1; onboarded=1", set: () => {} });
