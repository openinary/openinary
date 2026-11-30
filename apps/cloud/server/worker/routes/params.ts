// Request parsing shared by the media routes.

import { normalizeLevelPath } from "@openinary/core/url";
import { decodeSegment } from "../cdn/path.js";

/** "?paths=a,b,c": trimmed, empties dropped. A string is the 400 message. */
export function parseList(raw: string | undefined, max: number): string[] | string {
  const items = (raw ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length > max ? `Too many paths (max ${max})` : items;
}

/** Like parseList, each path normalized to a directory level. */
export function parseLevelList(
  raw: string | undefined,
  max: number,
): string[] | string {
  const items = parseList(raw, max);
  if (typeof items === "string") return items;
  const levels: string[] = [];
  for (const item of items) {
    const level = normalizeLevelPath(item);
    if (level === null) return "Invalid path";
    levels.push(level);
  }
  return levels;
}

/** The file path of a /storage/{path}[/suffix] request, decoded (media-ops cleans it). */
export function storageFilePath(pathname: string, suffix?: RegExp): string {
  const rest = pathname.replace(/^\/storage\/?/, "");
  return decodeSegment(suffix ? rest.replace(suffix, "") : rest);
}
