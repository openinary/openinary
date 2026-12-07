// Request parsing shared by the media routes.

import { normalizeLevelPath } from "@openinary/core/url";
import { decodeSegment } from "../cdn/path.js";

/**
 * A query parameter as sent, still percent-encoded. Lists are split on this:
 * c.req.query() has already turned a name's own "%2C" into a comma, which cut
 * "a,b.mp4" in two (its thumbnail was then never generated).
 */
export function rawQuery(url: string, name: string): string | undefined {
  const search = new URL(url).search.slice(1);
  for (const pair of search.split("&")) {
    const eq = pair.indexOf("=");
    if ((eq < 0 ? pair : pair.slice(0, eq)) === name) return eq < 0 ? "" : pair.slice(eq + 1);
  }
  return undefined;
}

/** "?paths=a,b,c" from rawQuery: split, then each decoded, trimmed, empties dropped. A string is the 400 message. */
export function parseList(raw: string | undefined, max: number): string[] | string {
  const items: string[] = [];
  for (const part of (raw ?? "").split(",")) {
    let item: string;
    try {
      item = decodeURIComponent(part.replace(/\+/g, " ")).trim();
    } catch {
      return "Invalid path";
    }
    if (item) items.push(item);
  }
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
