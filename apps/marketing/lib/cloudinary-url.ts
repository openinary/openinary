/**
 * Turns a Cloudinary delivery URL into the Openinary one, and says what it
 * kept, changed or dropped. Same rules as the migration guide in the docs
 * (migrate-from-cloudinary.mdx) and the transformation reference. An
 * unsupported parameter is dropped, never passed on: Openinary answers 404 to it.
 */
export type Note = { param: string; note: string };
export type Conversion =
  | { ok: true; url: string; kept: string[]; changed: Note[]; removed: Note[] }
  | { ok: false; error: string };

const BASE = "https://cdn.openinary.dev/b/YOUR_BUCKET";

const EFFECTS =
  /^(fill_light|blur|sharpen|unsharp_mask|grayscale|sepia|negate|brightness|contrast|saturation|hue|gamma|pixelate|trim|tint|colorize)(:.+)?$/;

const IMAGE: Record<string, RegExp> = {
  w: /^(\d+|auto)$/,
  h: /^(\d+|auto)$/,
  c: /^(fill|lfill|fill_pad|fit|limit|mfit|scale|crop|thumb|pad|lpad|mpad)$/,
  g: /^(center|north|south|east|west|[cnsew]|faces?|faces?_center|north_center|south_center|auto)$/,
  q: /^(\d+|auto)$/,
  f: /^(webp|jpe?g|png|avif|gif|auto)$/,
  a: /^((-?\d+|vflip|hflip)(\.(-?\d+|vflip|hflip))*|auto)$/,
  ar: /^(\d+:\d+|\d+(\.\d+)?)$/,
  b: /^(rgb:[0-9a-f]{3,8}|auto(:.+)?|blurred(:.+)?|[a-z]+)$/i,
  r: /^(max|\d+(:\d+){0,3})$/,
  dpr: /^\d+(\.\d+)?$/,
  o: /^\d+$/,
  co: /^(rgb:[0-9a-f]{3,8}|[a-z]+)$/i,
  bo: /^\d+px_solid_.+$/,
  e: EFFECTS,
};

const VIDEO: Record<string, RegExp> = {
  w: /^\d+$/,
  h: /^\d+$/,
  c: /^(fill|crop|fit|scale|pad)$/,
  q: /^(\d+|auto)$/,
  f: /^(mp4|webm|mov|webp|jpe?g|png|avif)$/,
  so: /^\d+(\.\d+)?$/,
  eo: /^\d+(\.\d+)?$/,
};

/** Every prefix Cloudinary uses, to tell "w_400,c_fill" from a folder called "my_photos". */
const PREFIX = /^(w|h|c|g|q|f|a|ar|b|r|so|eo|du|e|o|co|bo|dpr|d|l|u|fl|x|y|z|t|vc|ac|af|br|cs|dl|dn|fn|if|ki|pg|sp|vs)_.+/;
const isTransform = (segment: string) => segment.split(",").every((part) => PREFIX.test(part));

const WHY: Record<string, string> = {
  t: "Named transformation: write its parameters in the URL",
  l: "Overlay: rewrite it with Openinary's own l_ parameters",
  d: "Default image: self-hosted only for now",
};

export function convertCloudinaryUrl(input: string): Conversion {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Paste a Cloudinary URL to convert it." };
  const match = raw.match(/^(?:https?:\/\/)?res\.cloudinary\.com\/[^/]+\/(image|video|raw)\/([a-z]+)\/(.+)$/i);
  if (!match) return { ok: false, error: "That doesn't look like a Cloudinary URL. It should start with res.cloudinary.com." };
  const [, type, delivery, rest] = match as unknown as [string, string, string, string];
  if (delivery !== "upload")
    return { ok: false, error: `Only /upload/ URLs convert. /${delivery}/ has no equivalent on Openinary Cloud yet.` };

  const rules = type === "video" ? VIDEO : IMAGE;
  // A signature (s--abc--) covers the old URL, so it means nothing on the new one.
  const segments = rest.split(/[?#]/)[0]!.split("/").filter((s) => s && !/^s--.+--$/.test(s));
  const version = segments.findIndex((s, i) => /^v\d+$/.test(s) && segments.slice(0, i).every(isTransform));
  let start = version;
  if (start === -1) {
    start = segments.findIndex((s) => !isTransform(s));
    if (start === -1) start = segments.length - 1; // never eat the file itself
  }
  const path = segments.slice(version === -1 ? start : start + 1).join("/");
  if (!path) return { ok: false, error: "This URL has no file name in it." };

  const kept: string[] = [];
  const changed: Note[] = [];
  const removed: Note[] = [];

  const groups = segments.slice(0, start).map((segment) => {
    const parts = segment.split(",");
    const out: string[] = [];
    const keep = (from: string, to: string, note?: string) => {
      out.push(to);
      if (from === to) kept.push(to);
      else changed.push({ param: `${from} → ${to}`, note: note ?? (from.startsWith("q_") ? "One automatic quality, no levels" : "Openinary's spelling for it") });
    };
    for (const part of parts) {
      const at = part.indexOf("_");
      const key = part.slice(0, at);
      const value = part.slice(at + 1);
      const short = ["q", "f", "g"].includes(key) ? value.split(":")[0]! : value; // q_auto:good -> q_auto
      if (type === "image" && key === "c" && value === "auto") {
        const hasGravity = parts.some((p) => p.startsWith("g_"));
        keep(part, hasGravity ? "c_fill" : "c_fill,g_auto", "Automatic crop");
      } else if (type === "image" && key === "g" && /^(north|south)_(east|west)$/.test(value)) {
        keep(part, `g_${value.split("_")[0]}`, "Crops have no diagonal gravity");
      } else if (rules[key]?.test(short)) {
        keep(part, `${key}_${short}`);
      } else {
        removed.push({ param: part, note: (rules[key] ? undefined : WHY[key]) ?? "Not supported" });
      }
    }
    return out.join(",");
  });

  // Chains work on images only, up to five groups; a video takes one.
  const filled = groups.filter(Boolean);
  if (type === "image" && filled.length > 5)
    return { ok: false, error: "This URL chains more than five transformations. Openinary takes up to five." };
  const transform = type === "video" ? filled.join(",") : filled.join("/");
  if (version !== -1) changed.push({ param: segments[version]!, note: "Version number dropped, not needed" });
  if (!/\.[a-z0-9]{2,5}$/i.test(path)) changed.push({ param: path, note: "Add the file extension: Openinary paths include it" });

  return { ok: true, url: `${BASE}/t/${transform ? `${transform}/` : ""}${path}`, kept, changed, removed };
}
