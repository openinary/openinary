/** "412 KB", "38.2 MB" (the prototype's sizes), empty when unknown. */
export function fmtSize(bytes?: number | null) {
  if (bytes == null || Number.isNaN(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${i === 0 ? Math.round(v) : v.toFixed(v < 10 && i > 1 ? 2 : 1)} ${units[i]}`;
}

/** "2 Dec 14:02", with the year when it isn't this one. */
export function fmtDate(value?: string | number | Date | null) {
  if (value == null) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  return `${day} ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

/** "42 s", "3 min 05 s", "1 h 02 min". */
export function fmtDuration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
  return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} min`;
}

const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  psd: "image/vnd.adobe.photoshop",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  pdf: "application/pdf",
};
export const extOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");
export const mimeOf = (name: string) => MIME[extOf(name)] ?? (extOf(name) || "file");

/**
 * A video job's parameters as a rendition name: "1280×720 · MP4 · 0 to 15 s".
 * The keys are core's VideoTransformParams, as the job stored them.
 */
export function renditionLabel(paramsJson: string) {
  let p: Record<string, unknown> = {};
  try {
    p = JSON.parse(paramsJson) ?? {};
  } catch {}
  if (p.thumbnail) return `Poster frame${typeof p.thumbnailTime === "number" ? ` at ${p.thumbnailTime} s` : ""}`;
  const parts: string[] = [];
  const w = p.width as number | undefined;
  const h = p.height as number | undefined;
  if (w && h) parts.push(`${w}×${h}`);
  else if (h) parts.push(`${h}p`);
  else if (w) parts.push(`${w} wide`);
  if (typeof p.format === "string") parts.push(p.format.toUpperCase());
  if (typeof p.startOffset === "number" || typeof p.endOffset === "number")
    parts.push(`${p.startOffset ?? 0} to ${p.endOffset ?? "end"} s`);
  if (typeof p.quality === "number") parts.push(`q ${p.quality}`);
  return parts.length ? parts.join(" · ") : "Optimized original";
}
