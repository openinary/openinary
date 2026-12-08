import { ValidationError } from "../utils/errors";
import {
  parseAngle,
  parseBackgroundValue,
  parseBorder,
  parseColor,
  parseDpr,
  parseEffect,
} from "./effect-spec";
import {
  CombindedTransformParams,
  CropMode,
  FullGravityMode,
  GravityMode,
  ImageFormat,
  VideoFormat,
} from "../types";
import { IMAGE_OUTPUT_FORMATS, VIDEO_OUTPUT_FORMATS } from "./media-types";

/** The crop modes a c_ value resizes with. */
export const CROP_MODES = ["fill", "fit", "scale", "crop", "pad"] as const;

/** Every accepted c_ value and the crop mode it maps to. */
export const CROP_VALUES: Readonly<Record<string, CropMode>> = {
  fill: "fill",
  lfill: "fill",
  fill_pad: "fill",
  fit: "fit",
  limit: "fit",
  mfit: "fit",
  scale: "scale",
  crop: "crop",
  thumb: "crop",
  pad: "pad",
  lpad: "pad",
  mpad: "pad",
};

/** The gravities a g_ value crops toward. */
export const GRAVITIES = ["center", "north", "south", "east", "west", "face", "auto"] as const;

/** Every accepted g_ value and the gravity it maps to. */
export const GRAVITY_VALUES: Readonly<Record<string, GravityMode>> = {
  center: "center",
  c: "center",
  north: "north",
  north_center: "north",
  n: "north",
  south: "south",
  south_center: "south",
  s: "south",
  east: "east",
  e: "east",
  west: "west",
  w: "west",
  face: "face",
  faces: "face",
  face_center: "face",
  faces_center: "face",
  auto: "auto",
};

/** Every accepted lg_ value (case-insensitive) and the overlay anchor it maps to. */
export const OVERLAY_GRAVITY_VALUES: Readonly<Record<string, FullGravityMode>> = {
  north_west: FullGravityMode.NORTHWEST,
  northwest: FullGravityMode.NORTHWEST,
  top_left: FullGravityMode.NORTHWEST,
  nw: FullGravityMode.NORTHWEST,
  north: FullGravityMode.NORTH,
  north_center: FullGravityMode.NORTH,
  top: FullGravityMode.NORTH,
  top_center: FullGravityMode.NORTH,
  n: FullGravityMode.NORTH,
  north_east: FullGravityMode.NORTHEAST,
  northeast: FullGravityMode.NORTHEAST,
  top_right: FullGravityMode.NORTHEAST,
  ne: FullGravityMode.NORTHEAST,
  west: FullGravityMode.WEST,
  west_center: FullGravityMode.WEST,
  center_left: FullGravityMode.WEST,
  w: FullGravityMode.WEST,
  center: FullGravityMode.CENTER,
  c: FullGravityMode.CENTER,
  east: FullGravityMode.EAST,
  east_center: FullGravityMode.EAST,
  center_right: FullGravityMode.EAST,
  e: FullGravityMode.EAST,
  south_west: FullGravityMode.SOUTHWEST,
  southwest: FullGravityMode.SOUTHWEST,
  bottom_left: FullGravityMode.SOUTHWEST,
  sw: FullGravityMode.SOUTHWEST,
  south: FullGravityMode.SOUTH,
  south_center: FullGravityMode.SOUTH,
  bottom: FullGravityMode.SOUTH,
  bottom_center: FullGravityMode.SOUTH,
  s: FullGravityMode.SOUTH,
  south_east: FullGravityMode.SOUTHEAST,
  southeast: FullGravityMode.SOUTHEAST,
  bottom_right: FullGravityMode.SOUTHEAST,
  se: FullGravityMode.SOUTHEAST,
};

const oneOf = (values: readonly string[], ignoreCase = false) => {
  const allowed = new Set(ignoreCase ? values.map((v) => v.toLowerCase()) : values);
  return { test: (value: string) => allowed.has(ignoreCase ? value.toLowerCase() : value) };
};

const lookup = <T>(table: Readonly<Record<string, T>>, value: string): T | undefined =>
  Object.hasOwn(table, value) ? table[value] : undefined;

/**
 * The request path as a storage key. Hono's c.req.path is only decodeURI'd,
 * which leaves reserved characters (, & @ + = ; : $) percent-encoded, while
 * every write path stores keys fully decoded: "a, b.png" requested as
 * /t/a%2C%20b.png was looked up as "a%2C b.png" and 404'd. Safe on an
 * already-decoded path because Hono keeps "%25" encoded, so a literal "%" is
 * only decoded once.
 */
export const decodeRequestPath = (path: string): string => {
  try {
    return decodeURIComponent(path);
  } catch {
    // Malformed escape sequence: keep it as sent, like the storage routes.
    return path;
  }
};

/** Typed params of "/t/{transform}/{file}" or "{transform}/{file}". */
export const parseParams = (path: string): CombindedTransformParams => {
  const { transform } = splitTransformPath(path.replace(/^\/t\//, ""));
  return transform ? parseTransform(transform) : {};
};

/**
 * Most transformation groups one URL may chain. Each is a full sharp pass, so
 * the cap bounds the work one request can ask for.
 */
export const MAX_TRANSFORM_GROUPS = 5;

/**
 * Takes the leading transform segments off `segments` (in place) and returns
 * them joined with "/" ("w_360,c_fill/w_120,r_max"), "" when there is none.
 * Like Cloudinary, consecutive groups chain. A segment after the first is only
 * taken while a segment remains after it, so the file name itself is never
 * read as a transform.
 */
export function shiftTransformSegments(segments: string[]): string {
  const groups: string[] = [];
  while (
    isTransformSegment(segments[0]) &&
    (groups.length === 0 || segments.length > 1)
  ) {
    groups.push(segments.shift()!);
  }
  return groups.join("/");
}

/** The groups of a (possibly chained) transform, in URL order. */
export const transformGroups = (transform: string): string[] =>
  transform.split("/").filter(Boolean);

/**
 * Splits what follows a transform mount ("w_300,h_200/photos/a.jpg") into its
 * transform ("" when there is none; chained groups joined with "/") and the
 * file path.
 */
export function splitTransformPath(rest: string): {
  transform: string;
  filePath: string;
} {
  const segments = rest.replace(/^\/+/, "").split("/");
  const transform = shiftTransformSegments(segments);
  return { transform, filePath: segments.join("/") };
}

/**
 * What a delivery path below its mount names: the transform segment, the file,
 * and the typed params its derivative and video job are keyed on. d_ is split
 * off: it only matters when the file is missing, so it stays out of every key.
 */
export function deliveryTarget(rest: string): {
  transform: string;
  filePath: string;
  params: CombindedTransformParams;
  defaultImage: string | undefined;
} {
  const { transform, filePath } = splitTransformPath(rest);
  return { transform, filePath, ...transformParams(transform) };
}

/** The typed params of a transform segment, d_ split off (see deliveryTarget). */
export function transformParams(transform: string): {
  params: CombindedTransformParams;
  defaultImage: string | undefined;
} {
  const { defaultImage, ...params } = transform
    ? parseTransform(transform)
    : ({} as CombindedTransformParams);
  return { params, defaultImage };
}

/**
 * Valid values for each transformation key.
 * Used by isTransformSegment to reject folder names that happen to start with a known key.
 */
const TRANSFORM_VALUE_PATTERNS: Readonly<
  Record<TransformKey, { test(value: string): boolean }>
> = {
  w: /^\d+$|^auto$/,
  h: /^\d+$|^auto$/,
  c: oneOf(Object.keys(CROP_VALUES)),
  g: oneOf(Object.keys(GRAVITY_VALUES)),
  q: /^\d+$|^auto$/,
  f: oneOf([...IMAGE_OUTPUT_FORMATS, ...VIDEO_OUTPUT_FORMATS, "auto"]),
  // Degrees, auto, and Cloudinary's modes joined with "." (a_hflip.90).
  a: { test: (value: string) => parseAngle(value) !== undefined },
  dpr: { test: (value: string) => parseDpr(value) !== undefined },
  bo: { test: (value: string) => parseBorder(value) !== undefined },
  // Default image when the requested one is missing, folders as ":" like l_.
  d: /^[\w-]+(?:\:[\w-]+)*\.\w+$/,
  ar: /^\d+:\d+$|^\d+(?:\.\d+)?$/,
  // Colors (hex, rgb:hex, CSS names, transparent) and b_auto[:mode]...
  b: { test: (value: string) => parseBackgroundValue(value) !== undefined },
  bg: { test: (value: string) => parseBackgroundValue(value) !== undefined },
  so: /^\d+(?:\.\d+)?$/,
  eo: /^\d+(?:\.\d+)?$/,
  t: /^(true|1|\d+)$/,
  tt: /^\d+(?:\.\d+)?$/,
  r: /^max$|^\d+(?::\d+){0,3}$/,
  // ":" is the only folder separator an overlay may use: no "/", "%", ".."
  // or leading separator, which is what lets the Cloud Worker confine it to
  // the tenant (scopeOverlaySegment).
  l: /^[\w-]+(?:\:[\w-]+)*\.\w+$/,
  lo: /^(100|[1-9]\d|[0-9])$/,
  lt: /^(true|1|\d+)$/,
  lx: /^\d+$/,
  ly: /^\d+$/,
  // Overlay size is capped like an output dimension, 8192 px
  lw: /^([1-9]\d{0,2}|[1-7]\d{3}|80\d{2}|81[0-8]\d|819[0-2])$|^auto$/,
  lh: /^([1-9]\d{0,2}|[1-7]\d{3}|80\d{2}|81[0-8]\d|819[0-2])$|^auto$/,
  lg: oneOf(Object.keys(OVERLAY_GRAVITY_VALUES), true),
  ls: /^\d+$/,
  // Effects carry their own argument grammar (e_blur:300, e_tint:40:blue:0p),
  // validated by the same table that applies them.
  e: { test: (value: string) => parseEffect(value) !== undefined },
  o: /^(100|[1-9]?\d)$/,
  co: { test: (value: string) => parseColor(value) !== undefined },
};

const isValidTransformPair = (part: string): boolean => {
  const underscoreIndex = part.indexOf("_");
  if (underscoreIndex === -1) return false;
  const key = part.substring(0, underscoreIndex);
  const value = part.substring(underscoreIndex + 1);
  if (!value) return false;
  const pattern = TRANSFORM_VALUE_PATTERNS[key as TransformKey];
  return pattern !== undefined && pattern.test(value);
};

/**
 * Check if a path segment is a transformation definition (e.g. "w_300,h_300,c_fill").
 * Every comma-separated part must be a valid key_value pair to avoid false positives
 * on folder names like "w_photos", "f_family", or "bg_images".
 */
export const isTransformSegment = (segment: string | undefined): boolean => {
  if (!segment) return false;
  const parts = segment.split(",").filter(Boolean);
  return parts.length > 0 && parts.every(isValidTransformPair);
};

type TransformKey =
  | "w"
  | "h"
  | "c"
  | "g"
  | "q"
  | "f"
  | "a"
  | "ar"
  | "b"
  | "bg"
  | "so"
  | "eo"
  | "t" // thumbnail
  | "tt" // thumbnail time
  | "r" // round corners
  | "l" // overlay layer image path
  | "lo" // overlay opacity
  | "lt" // overlay tiled
  | "lx" // overlay left offset
  | "ly" // overlay top offset
  | "lw" // overlay width
  | "lh" // overlay height
  | "lg" // overlay gravity
  | "ls" // overlay tile spacing
  | "e" // effect, repeatable, applied in URL order
  | "o" // opacity 0-100
  | "co" // color qualifier (e_colorize)
  | "dpr" // device pixel ratio, multiplies w and h
  | "bo" // border
  | "d"; // default image

/** Splits a transform segment into its key/value pairs, in URL order. */
export function transformPairs(segment: string): [string, string][] {
  const pairs: [string, string][] = [];
  for (const part of segment.split(",")) {
    const underscoreIndex = part.indexOf("_");
    if (underscoreIndex === -1) continue;
    pairs.push([part.substring(0, underscoreIndex), part.substring(underscoreIndex + 1)]);
  }
  return pairs;
}

/**
 * Typed params of a transform, chained groups included: the last group is the
 * top level and the ones before it go to `chain`. A chain whose earlier
 * groups only carried output keys collapses to a single group.
 */
const parseTransform = (transform: string): CombindedTransformParams => {
  const groups = transformGroups(transform);
  if (groups.length > MAX_TRANSFORM_GROUPS) {
    throw new ValidationError(
      `At most ${MAX_TRANSFORM_GROUPS} chained transformation groups are supported.`,
    );
  }
  const parsed = groups.map(parseGroup);
  const params = parsed.pop() ?? {};
  // Only the final encode has a format and a quality, and a fallback image
  // stands in for the whole chain: whichever group sets one, the last wins.
  for (const group of [...parsed].reverse()) {
    for (const key of HOISTED_KEYS) {
      if (group[key] !== undefined && params[key] === undefined) {
        (params as Record<string, unknown>)[key] = group[key];
      }
    }
  }
  // Only the first pass reads the original's EXIF: a_ignore anywhere in the
  // chain is meant for it.
  const ignoreOrientation = [...parsed, params].some((g) => g.ignoreOrientation);
  const chain = parsed
    .map((group) => {
      const step = { ...group };
      for (const key of HOISTED_KEYS) delete step[key];
      return step;
    })
    .filter((step) => Object.keys(step).length > 0);
  if (chain.length === 0) return params;
  // A last group of output keys only (w_100/f_webp) is the group before it,
  // encoded: fold it in, so both spellings render and cache as one.
  let last = params;
  if (Object.keys(params).every((key) => isOutputOnlyKey(key))) {
    const { ignoreOrientation: _ignore, ...output } = params;
    last = { ...chain.pop()!, ...output };
    if (chain.length === 0) {
      if (ignoreOrientation) last.ignoreOrientation = true;
      return last;
    }
  }
  if (ignoreOrientation) {
    chain[0].ignoreOrientation = true;
    delete last.ignoreOrientation;
  }
  // sortedKey only sorts the top level: sort each step too, so the order
  // pairs are written in within a group never splits a cache key.
  return { ...last, chain: chain.map(sortKeys) };
};

const HOISTED_KEYS = ["format", "quality", "defaultImage"] as const;

const isOutputOnlyKey = (key: string): boolean =>
  key === "ignoreOrientation" || (HOISTED_KEYS as readonly string[]).includes(key);

const sortKeys = <T extends object>(object: T): T =>
  Object.fromEntries(
    Object.keys(object).sort().map((key) => [key, object[key as keyof T]]),
  ) as T;

const parseGroup = (segment: string): CombindedTransformParams => {
  const params: CombindedTransformParams = {};
  let dpr: number | undefined;

  for (const [key, value] of transformPairs(segment)) {
    switch (key as TransformKey) {
      case "w":
        params.width = value === "auto" ? undefined : parseInt(value);
        break;
      case "h":
        params.height = value === "auto" ? undefined : parseInt(value);
        break;
      case "c":
        params.crop = mapCropMode(value);
        // A separate param rather than new crop names, so c_fill, c_pad,
        // c_fit and c_limit URLs keep the params (and cache keys) they had.
        if (RESIZE_LIMITS[value]) params.resizeLimit = RESIZE_LIMITS[value];
        break;
      case "g":
        params.gravity = mapGravity(value);
        break;
      case "q":
        params.quality = value === "auto" ? "auto" : parseInt(value);
        break;
      case "f":
        params.format = value as VideoFormat & ImageFormat;
        break;
      case "a": {
        // a_ignore alone sets nothing else, so it has no rotate key.
        if (value.split(".").includes("ignore")) params.ignoreOrientation = true;
        if (value === "ignore") break;
        const angle = parseAngle(value);
        params.rotate = angle?.rotate;
        if (angle?.flip) params.flip = angle.flip;
        break;
      }
      case "dpr":
        dpr = parseDpr(value);
        break;
      case "bo":
        params.border = value;
        break;
      case "d":
        params.defaultImage = value.replaceAll(":", "/");
        break;
      case "ar":
        params.aspect = value;
        break;
      case "b":
      case "bg":
        params.background = mapBackground(value);
        break;
      case "so":
        params.startOffset = parseInt(value);
        break;
      case "eo":
        params.endOffset = parseInt(value);
        break;
      case "t":
        params.thumbnail = !!value;
        break;
      case "tt":
        params.thumbnailTime = parseFloat(value);
        break;
      case "r":
        params.radius = value;
        break;
      case "l":
        params.overlayPath = overlayPathFromValue(value);
        break;
      case "lt":
        params.overlayTiled = !!value;
        break;
      case "lx":
        params.overlayXOffset = parseInt(value);
        break;
      case "ly":
        params.overlayYOffset = parseInt(value);
        break;
      case "lo":
        params.overlayOpacity = parseInt(value);
        break;
      case "lw":
        params.overlayWidth = value === "auto" ? undefined : parseInt(value);
        break;
      case "lh":
        params.overlayHeight = value === "auto" ? undefined : parseInt(value);
        break;
      case "ls":
        params.overlayTileSpacing = parseInt(value);
        break;
      case "lg":
        params.overlayGravity = mapFullGravity(value);
        break;
      case "e":
        // Kept as written: effect-spec parses the arguments again when the
        // effect is applied, and the raw string is what the cache key hashes.
        params.effects = [...(params.effects ?? []), value];
        break;
      case "o":
        params.opacity = parseInt(value);
        break;
      case "co":
        params.color = parseColor(value);
        break;
    }
  }

  // dpr_2 with w_400 is exactly w_800: same params, same cached derivative.
  if (dpr !== undefined && dpr !== 1) {
    if (params.width) params.width = Math.round(params.width * dpr);
    if (params.height) params.height = Math.round(params.height * dpr);
  }

  if ((params.overlayXOffset == null) !== (params.overlayYOffset == null))
    throw new ValidationError(
      "Validating overlay offset failed. lx_ and ly_ have to be set together.",
    );

  return params;
};

/**
 * The overlay's storage path from an l_ value, ":" being the folder separator
 * ("brand:logo.png" -> "brand/logo.png"). A malformed escape is kept as sent
 * instead of throwing, which answered 500.
 */
export function overlayPathFromValue(value: string): string {
  return decodeRequestPath(value)
    .replace(/\.\./g, "")
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/+/, "")
    .replaceAll(":", "/");
}

/** lfill/lpad never enlarge, mfit/mpad never reduce. */
export const RESIZE_LIMITS: Readonly<Record<string, "down" | "up">> = {
  lfill: "down",
  lpad: "down",
  mfit: "up",
  mpad: "up",
};

export const mapCropMode = (value: string): CropMode => lookup(CROP_VALUES, value) ?? "fill";

export const mapGravity = (value: string): GravityMode => lookup(GRAVITY_VALUES, value) ?? "center";

export const mapFullGravity = (value: string): FullGravityMode | undefined =>
  lookup(OVERLAY_GRAVITY_VALUES, value.toLowerCase());

// Validated by the b/bg pattern, so never undefined there.
export const mapBackground = (value: string): string =>
  parseBackgroundValue(value) ?? value;
