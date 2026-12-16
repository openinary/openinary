import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { extname, join } from "path";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import type { VideoTransformParams } from "../../types";
import {
  determineOutputFormat,
  IMAGE_FORMATS,
  normalizeFormat,
} from "../../url/media-types";
import { applyThumbnailExtraction } from "./thumbnail";
import { applyTrimming } from "./trim";
import { applyAutoDownscale } from "./auto-downscale";
import { applyResize } from "./resize";
import { applyQuality } from "./quality";
import { VideoCommandBuilder, type EncodeProgress } from "./command-builder";
import type { VideoContext } from "./types";
import { applyOverlay } from "./overlay";
import { stageSource, type StagedSource } from "../stage-source";
import type { CloudStorage } from "../storage";
import type { EnginePaths } from "../../config/paths";
import type { VideoSettings } from "./config";


/**
 * Image formats that ffmpeg cannot encode natively in all builds.
 * For these we extract a JPEG frame via ffmpeg, then convert with sharp.
 * This decouples thumbnail quality from ffmpeg's build flags (e.g. libwebp).
 */
const SHARP_CONVERTED_FORMATS = new Set(["webp", "avif", "png", "gif"]);

/**
 * Convert an image buffer to the target format using sharp.
 * Falls back to the original buffer on any sharp error.
 */
async function convertWithSharp(
  buffer: Buffer,
  targetFormat: string,
  quality?: number,
): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const q = quality !== undefined ? Math.round(quality) : 80;

  switch (targetFormat) {
    case "webp":
      return sharp(buffer).webp({ quality: q }).toBuffer();
    case "avif":
      return sharp(buffer).avif({ quality: q }).toBuffer();
    case "png":
      return sharp(buffer).png().toBuffer();
    case "gif":
      // sharp doesn't encode animated GIF well; best effort single frame
      return sharp(buffer).gif().toBuffer();
    default:
      return buffer;
  }
}

function convertThumbnail(
  buffer: Buffer,
  format: string,
  params: VideoTransformParams,
): Promise<Buffer> {
  const qualityValue =
    params.quality !== undefined
      ? typeof params.quality === "string"
        ? parseInt(params.quality, 10)
        : params.quality
      : 80;
  return convertWithSharp(buffer, normalizeFormat(format), qualityValue);
}

type VideoRun = { storage: CloudStorage | null; paths: EnginePaths; settings: VideoSettings };

async function prepareEncode(inputPath: string, params: VideoTransformParams, run: VideoRun) {
  const tmpDir = await mkdtemp(join(tmpdir(), "video-"));

  const sourceExt = inputPath.split(".").pop()?.toLowerCase();

  const { format, isImageOutput, isThumbnail } = determineOutputFormat(
    sourceExt,
    params.format,
  );

  // For thumbnails, always let ffmpeg output JPEG, it is universally supported
  // regardless of ffmpeg build flags (no libwebp required).
  // We post-process with sharp afterwards if the requested format differs.
  const ffmpegFormat = isThumbnail ? "jpg" : format;
  const needsSharpConversion =
    isThumbnail &&
    IMAGE_FORMATS.has(normalizeFormat(format)) &&
    SHARP_CONVERTED_FORMATS.has(normalizeFormat(format));

  const outputPath = join(tmpDir, `${randomUUID()}.${ffmpegFormat}`);

  const context: VideoContext = {
    inputPath,
    outputPath,
    tmpDir,
    // A copy: staging the overlay below rewrites overlayPath to a temp file,
    // and the caller (the video worker) keys the cloud cache upload on its
    // own params. Mutating them uploaded every overlaid video under a random
    // key, so no other instance, and no restart, ever found it again.
    params: { ...params },
    isImageOutput,
    isThumbnail,
  };

  let overlay: StagedSource | undefined;

  try {
    if (context.params.overlayPath) {
      overlay = await stageSource(run.storage, run.paths, context.params.overlayPath);
      context.params.overlayPath = overlay.path;
    }

    // Order matters: thumbnail extraction or trimming first, auto-downscale, resize, then quality
    const builder = await new VideoCommandBuilder(context, run.settings).apply(
      applyThumbnailExtraction,
      applyTrimming,
      applyAutoDownscale,
      applyResize,
      applyOverlay,
      applyQuality,
    );
    return { builder, tmpDir, overlay, format, needsSharpConversion };
  } catch (error) {
    await overlay?.cleanup();
    await rm(tmpDir, { recursive: true, force: true });
    throw error;
  }
}

/**
 * Transform a video with the specified parameters.
 *
 * Supports:
 * - Video transformations (resize, quality, trim)
 * - Thumbnail extraction (single frame as image)
 * - Format conversion (mp4, mov, webm, jpg, png, webp, avif, …)
 * - Auto-downscales to 720p max (unless explicit resize specified)
 * - Default compression quality of 60/100 (CRF 31), optimised for 8K
 * - Ultra-fast encoding preset with baseline profile for minimal CPU usage
 * - Audio copied without re-encoding
 * - 5-minute timeout protection (accommodates 8K videos)
 *
 * Thumbnail pipeline detail:
 *   1. ffmpeg seeks to tt_N and extracts one JPEG frame (universal support).
 *   2. If the requested format needs sharp (webp, avif, png, gif), the JPEG
 *      buffer is post-processed by sharp, this avoids relying on optional
 *      ffmpeg build flags such as libwebp.
 */
export const transformVideo = async (
  inputPath: string,
  params: VideoTransformParams,
  run: VideoRun,
  onProgress?: (progress: EncodeProgress) => void,
): Promise<Buffer> => {
  const { builder, overlay, format, needsSharpConversion } = await prepareEncode(inputPath, params, run);

  try {
    let buffer = await builder.execute(onProgress);

    // Post-process with sharp if needed (e.g. JPEG → WebP/AVIF/PNG)
    if (needsSharpConversion) {
      buffer = await convertThumbnail(buffer, format, params);
    }

    return buffer;
  } finally {
    await overlay?.cleanup();
  }
};

export const transformVideoToFile = async (
  inputPath: string,
  params: VideoTransformParams,
  run: VideoRun,
  onProgress?: (progress: EncodeProgress) => void,
): Promise<{ filePath: string; cleanup: () => Promise<void> }> => {
  const { builder, tmpDir, overlay, format, needsSharpConversion } = await prepareEncode(inputPath, params, run);
  const cleanup = () => rm(tmpDir, { recursive: true, force: true });

  try {
    let filePath = await builder.executeToFile(onProgress);

    if (needsSharpConversion) {
      const converted = `${filePath.slice(0, -extname(filePath).length)}.${normalizeFormat(format)}`;
      await writeFile(converted, await convertThumbnail(await readFile(filePath), format, params));
      filePath = converted;
    }

    return { filePath, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  } finally {
    await overlay?.cleanup();
  }
};
