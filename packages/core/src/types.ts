import type { CacheKeyFn } from "./url/cache-key";
import type { CROP_MODES, GRAVITIES } from "./url/grammar";
import type { IMAGE_OUTPUT_FORMATS, VIDEO_OUTPUT_FORMATS } from "./url/media-types";

export type CropMode = (typeof CROP_MODES)[number];
export type GravityMode = (typeof GRAVITIES)[number];
export type ImageFormat = (typeof IMAGE_OUTPUT_FORMATS)[number] | "auto";
export type VideoFormat = (typeof VIDEO_OUTPUT_FORMATS)[number];
export enum FullGravityMode {
  NORTH = "north",
  NORTHEAST = "northeast",
  SOUTHEAST = "southeast",
  SOUTH = "south",
  SOUTHWEST = "southwest",
  WEST = "west",
  NORTHWEST = "northwest",
  EAST = "east",
  CENTER = "center",
}

export interface BackgroundColor {
  r: number;
  g: number;
  b: number;
  alpha: number;
}

export interface ImageResizeTransformParams {
  crop?: CropMode;
  /** c_lfill/c_lpad: never enlarge ("down"); c_mfit/c_mpad: never reduce ("up"). */
  resizeLimit?: "down" | "up";
  gravity?: GravityMode;
  background?: string;
  width?: number;
  height?: number;
}

export interface OverlayTransformParams {
  overlayPath?: string;
  overlayOpacity?: number;
  overlayWidth?: number;
  overlayHeight?: number;
  overlayGravity?: FullGravityMode;
  overlayXOffset?: number;
  overlayYOffset?: number;
  overlayTiled?: boolean;
  overlayTileSpacing?: number;
}

export interface ImageTransformParams
  extends ImageResizeTransformParams, OverlayTransformParams {
  aspect?: string;
  rotate?: number;
  flip?: "h" | "v" | "hv"; // a_hflip / a_vflip, applied before rotate
  // a_ignore: keep the stored pixel orientation instead of following EXIF.
  // Only ever set to true, so URLs without a_ignore keep their cache keys.
  ignoreOrientation?: boolean;
  quality?: number | "auto";
  format?: ImageFormat;
  radius?: string; // e.g. "150", "20:80", "20:0:40:60", "max"
  effects?: string[]; // e_ values in URL order, e.g. ["fill_light:70:20", "blur:300"]
  opacity?: number; // o_, 0-100
  color?: string; // co_, normalized to "#rrggbb", used by e_colorize
  border?: string; // bo_, e.g. "4px_solid_red"
}

export interface VideoTransformParams extends OverlayTransformParams {
  format?: VideoFormat | ImageFormat;
  startOffset?: number;
  endOffset?: number;
  width?: number;
  height?: number;
  crop?: CropMode;
  gravity?: GravityMode;
  quality?: number | "auto";
  thumbnail?: boolean;
  thumbnailTime?: number;
}

export type CombindedTransformParams = ImageTransformParams &
  VideoTransformParams & {
    /**
     * d_: path of the image to serve when the requested one is missing.
     * Taken out of the params before anything is keyed or cached.
     */
    defaultImage?: string;
    /**
     * Chained transformations ("/t/w_360,c_fill/w_120,r_max/a.jpg"): the
     * groups before the last one, in URL order, each applied to the result of
     * the one before it; the rest of these params is the last group. Unset on
     * a single group, so those params (and cache keys) stay as they were.
     * Output-only keys (format, quality) and d_ are hoisted to the top level.
     */
    chain?: CombindedTransformParams[];
  };

export interface StorageConfig {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint?: string; // Required for non-AWS providers (R2, Minio, etc.)
  publicUrl?: string; // Public URL of the bucket
  /**
   * Key prefix media is stored under, relative to the bucket root. Defaults to
   * "public" when unset, which is the layout every existing deployment has.
   *
   * Setting it to "" stores media at the bucket root. That is what lets
   * Openinary serve a bucket whose layout it does not own: an uploader already
   * writing `photos/2024/sunset.jpg` can be delivered at
   * /t/photos/2024/sunset.jpg without moving a single object.
   */
  prefix?: string;
  /** Optional private local file for aggregate stats; unset keeps S3 persistence. */
  statsPath?: string;
  /** How derivative keys are derived. Defaults to sortedKey. */
  keyFor?: CacheKeyFn;
}

/** HTTP client tuning for the storage backend. All fields optional; timeouts of 0/undefined mean "disabled". */
export interface StorageClientOptions {
  /**
   * DNS lookup for the provider's host, as https.Agent takes it. Lets a host
   * serving customer-supplied endpoints refuse ones resolving inward.
   */
  lookup?: import("net").LookupFunction;
  maxSockets?: number;
  connectionTimeout?: number;
  requestTimeout?: number;
  socketTimeout?: number;
}

export interface CacheEntry {
  exists: boolean;
  timestamp: number;
  etag?: string;
}

export interface OptimizationResult {
  buffer: Buffer;
  format: string;
  originalSize: number;
  optimizedSize: number;
  savings: number;
  compressionRatio: number;
}
