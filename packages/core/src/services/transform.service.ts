import { stat } from "fs/promises";
import path from "path";
import { derivativeCachePath, deleteCachedFiles } from "../utils/cache";
import { transformGroups, transformParams } from "../url/grammar";
import type { CloudStorage } from "../utils/storage/index";
import { determineOptimalFormatForCache } from "../url/negotiate";
import { Compression } from "../utils/image/compression";
import logger, { serializeError } from "../utils/logger";
import type { VideoJobQueue } from "../utils/video-job-queue";
import type { EnginePaths } from "../config/paths";
import {
  applyChain,
  checkCloudCache,
  checkLocalCache,
  findSource,
  processImage,
  processVideo,
  saveToCaches,
} from "./transform-steps";
import { stageSource, type StagedSource } from "../utils/stage-source";
import { TRANSFORMATION_PRIORITY } from "../utils/video/config";
import { processingBody, processingHeaders, videoFailedResponse, videoFailureRetryIn } from "../eta";
import {
  contentTypeForFormat,
  determineOutputFormat,
  isTransformableImageExt,
  isVideoExt,
} from "../url/media-types";
import type { CombindedTransformParams } from "../types";
import { NotFoundError, ValidationError } from "../utils/errors";
import { derivativeEtag, parseByteRange, sniffImageContentType } from "../utils/delivery-headers";

// libvips' wording for camera JPEGs browsers decode but libjpeg refuses.
const isRecoverableJpegError = (error: unknown, ext: string | undefined) => {
  if (!ext?.match(/^jpe?g$/i)) return false;
  const message = error instanceof Error ? error.message : String(error);
  return /VipsJpeg:\s*Invalid SOS parameters for sequential JPEG/i.test(message);
};

const IMMUTABLE = "public, max-age=31536000, must-revalidate";

export interface TransformRequest {
  /** The transform segment ("w_300,c_fill"), "" for the untouched original. */
  transform: string;
  filePath: string;
  userAgent: string;
  acceptHeader?: string;
  /**
   * Read the original from here rather than from this instance's storage.
   * Changes where the source bytes come from and nothing else: the cache, on
   * both sides, stays this instance's own.
   */
  sourceUrl?: string;
  /** The request's Range header, honoured on the untouched original only. */
  range?: string;
}

/**
 * How a delivery was served, for anyone measuring it (the self-hosted API's
 * OpenTelemetry export reads it).
 * - original: the stored file, untouched
 * - cache: a derivative rendered earlier
 * - transformed: rendered during this request
 * - queued: a video transcode handed to the job queue (202)
 * - failed: a video transcode that failed for good, cooling down (422)
 */
export type TransformOutcome = "original" | "cache" | "transformed" | "queued" | "failed";

export interface TransformMedia {
  kind: "media";
  buffer?: Buffer;
  /** Set instead of buffer for large payloads served without buffering */
  stream?: ReadableStream<Uint8Array>;
  contentType: string;
  headers: Record<string, string>;
  /** 200 when unset */
  status?: number;
  outcome: TransformOutcome;
}

/** 400 for a ValidationError, 404 for a NotFoundError, 500 for anything else. */
export interface TransformFailure {
  kind: "error";
  status: 400 | 404 | 500;
  message: string;
}

export type TransformResult = TransformMedia | TransformFailure;

export class TransformService {
  private compression = new Compression();
  /** Image renders under way, so requests for the same derivative share one. */
  private renders = new Map<string, Promise<TransformMedia>>();

  /**
   * `urlPrefix` is where the app mounts this instance's routes ("" or
   * "/b/{id}"), so the statusUrl of a 202 names the same bucket.
   */
  constructor(
    private storage: CloudStorage | null,
    private queue: VideoJobQueue,
    private paths: EnginePaths,
    private urlPrefix = "",
  ) {}

  async transform(request: TransformRequest): Promise<TransformResult> {
    const { transform, filePath, userAgent, acceptHeader, sourceUrl, range } = request;

    try {
      const { params, defaultImage } = transformParams(transform);
      const ext = filePath.split(".").pop()?.toLowerCase();

      const effectiveParams = this.effectiveParams(ext, params, userAgent, acceptHeader);
      const cachePath = derivativeCachePath(this.paths.cache, filePath, effectiveParams);

      const missing = await findSource(this.storage, this.paths.public, filePath, sourceUrl);
      if (missing) {
        await this.forgetDerivatives(filePath);
        if (defaultImage && defaultImage !== filePath && transform && !sourceUrl) {
          return await this.transformDefaultImage(request, defaultImage);
        }
        throw new NotFoundError(missing);
      }

      // A bare /t/<path> URL delivers the untouched original for any stored type
      // (video, audio, 3D). Images always carry an auto-selected format at this
      // point, so they keep optimizing; transcoding only happens when the URL
      // asks for it, either with explicit parameters or with q_auto.
      if (Object.keys(effectiveParams).length === 0) {
        return await this.streamOriginal(filePath, ext ?? "", sourceUrl, range);
      }

      const deliver = async () => {
        const cached =
          (await checkCloudCache(this.storage, filePath, effectiveParams)) ??
          (await checkLocalCache(cachePath));
        return cached
          ? this.cachedResult(cached, effectiveParams, ext)
          : await this.processFile(ext, effectiveParams, cachePath, request);
      };
      // Transcodes are deduplicated by the job queue.
      const result =
        isVideoExt(ext) && !effectiveParams.thumbnail
          ? await deliver()
          : await this.shareRender(`${cachePath}\0${sourceUrl ?? ""}`, deliver);
      // The format was picked from this client's Accept: shared caches in front
      // must not hand it to a client that cannot decode it.
      if (result.kind === "media" && effectiveParams.format !== params.format) {
        result.headers = { ...result.headers, Vary: "Accept" };
      }
      return result;
    } catch (error) {
      return this.errorResult(error, request);
    }
  }

  /**
   * d_: serve the default image, with the same transformation, in place of a
   * missing one. Rendered and cached under the default image's own path, so
   * the missing path never gets a cached derivative and the real file shows
   * up as soon as it is uploaded. The response is kept out of shared caches
   * for the same reason, like Cloudinary's placeholder responses.
   */
  private async transformDefaultImage(
    request: TransformRequest,
    defaultImage: string,
  ): Promise<TransformResult> {
    // d_ may sit in any chained group: drop it from each, and any group it
    // was alone in.
    const transform = transformGroups(request.transform)
      .map((group) =>
        group
          .split(",")
          .filter((part) => part && !part.startsWith("d_"))
          .join(","),
      )
      .filter(Boolean)
      .join("/");
    const result = await this.transform({ ...request, transform, filePath: defaultImage });
    if (result.kind === "media" && (!result.status || result.status === 200)) {
      result.headers = {
        ...result.headers,
        "Cache-Control": "private, max-age=60",
        "X-Default-Image": defaultImage,
      };
    }
    return result;
  }

  /**
   * Runs `deliver`, or waits for the run already under way for the same key.
   * The cache lookup is part of the run: a request arriving as a render ends
   * either joins it or finds what it saved.
   */
  private async shareRender(
    key: string,
    deliver: () => Promise<TransformMedia>,
  ): Promise<TransformMedia> {
    const running = this.renders.get(key);
    if (running) {
      const shared = await running;
      // A stream (the original, when a JPEG can't be decoded) is read once.
      return shared.stream ? await deliver() : { ...shared, headers: { ...shared.headers } };
    }
    const run = deliver().finally(() => this.renders.delete(key));
    this.renders.set(key, run);
    const result = await run;
    return { ...result, headers: { ...result.headers } };
  }

  /** Params with the negotiated format an image without f_ (or with f_auto) is encoded in. */
  private effectiveParams(
    ext: string | undefined,
    params: CombindedTransformParams,
    userAgent?: string,
    acceptHeader?: string,
  ): CombindedTransformParams {
    // f_auto is negotiated like no format, so the cache key names the format the
    // client gets (the Cloud Worker does the same).
    if ((params.format && params.format !== "auto") || !isTransformableImageExt(ext)) {
      return { ...params };
    }
    const format = determineOptimalFormatForCache(userAgent, acceptHeader, ext);
    return { ...params, format: format as CombindedTransformParams["format"] };
  }

  private cachedResult(
    buffer: Buffer,
    effectiveParams: CombindedTransformParams,
    ext: string | undefined,
  ): TransformMedia {
    const headers: Record<string, string> = {
      "Cache-Control": IMMUTABLE,
      ETag: derivativeEtag(buffer),
      "Content-Length": buffer.length.toString(),
    };
    if (isVideoExt(ext)) headers["X-Video-Status"] = "ready";

    // Video sources derive the type from the requested output format: f_avif
    // on a .mp4 caches an image, and the path's extension would mislabel it
    // video/mp4 (browsers then render an empty player). Images: the cached
    // bytes say what they are; the path keeps the source extension, so
    // falling back to it labelled AVIF as image/jpeg.
    const contentType = isVideoExt(ext)
      ? contentTypeForFormat(determineOutputFormat(ext, effectiveParams.format).format)
      : (sniffImageContentType(buffer) ?? "");

    return { kind: "media", buffer, contentType, headers, outcome: "cache" };
  }

  private async processFile(
    ext: string | undefined,
    effectiveParams: CombindedTransformParams,
    cachePath: string,
    request: TransformRequest,
  ): Promise<TransformMedia> {
    const { filePath, sourceUrl } = request;
    const chain = effectiveParams.chain ?? [];
    // Chaining is an image feature: a transcode is one ffmpeg pass, and a
    // thumbnail is a single frame grab.
    if (chain.length > 0 && !isTransformableImageExt(ext)) {
      throw new ValidationError("Chained transformations are only supported on images.");
    }
    // Video transformations (non-thumbnail) are processed by the background
    // job queue, which stages its own source copy when it picks the job up,
    // possibly minutes later and long after a signed sourceUrl would have
    // expired. A remote source therefore covers images and video thumbnails,
    // not transcodes.
    if (isVideoExt(ext) && !effectiveParams.thumbnail) {
      return await this.queueVideo(request, effectiveParams);
    }

    const isImage = isTransformableImageExt(ext);

    // Reached only when effectiveParams is non-empty - the bare-URL case
    // streams the original above. A transform was requested on a type nothing
    // here knows how to transform (audio, 3D, /t/w_500/doc.pdf). Rejected
    // before staging the source rather than serving the original, which would
    // hide a bug in whatever built this URL.
    if (!isImage && !isVideoExt(ext)) {
      throw new ValidationError(
        `${ext ? `.${ext}` : "This file type"} can't be transformed. Request /t/${filePath} for the original.`,
      );
    }

    // Checked before the source is staged, so a bad l_ never downloads it.
    for (const { overlayPath } of [...chain, effectiveParams]) {
      if (overlayPath && (await findSource(this.storage, this.paths.public, overlayPath))) {
        throw new ValidationError(`Overlay image not found: ${overlayPath}`);
      }
    }

    let source: StagedSource | undefined;
    let overlay: StagedSource | undefined;
    let chained: Awaited<ReturnType<typeof applyChain>> | undefined;
    try {
      source = await stageSource(this.storage, this.paths, filePath, sourceUrl);

      if (!isImage) {
        // A video thumbnail. transformVideo stages its own overlay.
        const result = await processVideo(source.path, effectiveParams, {
          storage: this.storage,
          paths: this.paths,
          settings: this.queue.videoSettings,
        });
        return {
          kind: "media",
          buffer: result.buffer,
          contentType: result.contentType,
          headers: {
            "Content-Length": result.buffer.length.toString(),
            "Cache-Control": IMMUTABLE,
          },
          outcome: "transformed",
        };
      }

      // The staged overlay lives in a copy of the params so the cache key and
      // ETag keep the public overlay path.
      // The chain field stays on effectiveParams (it is part of the cache
      // key); the last pass only gets its own group.
      const { chain: _chain, ...lastGroup } = effectiveParams;
      let imageParams: CombindedTransformParams = lastGroup;
      if (effectiveParams.overlayPath) {
        overlay = await stageSource(this.storage, this.paths, effectiveParams.overlayPath);
        imageParams = { ...lastGroup, overlayPath: overlay.path };
      }

      let result: Awaited<ReturnType<typeof processImage>>;
      try {
        let input = source.path;
        let sizing: Parameters<typeof processImage>[4] = {};
        if (chain.length > 0) {
          chained = await applyChain(source.path, chain, this.paths.temp, (overlayPath) =>
            stageSource(this.storage, this.paths, overlayPath),
          );
          input = chained.path;
          // The last pass reads a lossless PNG: judge size by the original,
          // and count a size set in any group as asked for.
          sizing = {
            sized: [...chain, lastGroup].some((group) => group.width || group.height),
            sizeHint: (await stat(source.path)).size,
          };
        }
        result = await processImage(input, imageParams, this.compression, this.paths.temp, sizing);
      } catch (error) {
        // Do not make the uploaded original unreachable: serve it untouched,
        // without writing it into the transformed cache under a misleading key.
        if (!isRecoverableJpegError(error, ext)) throw error;
        const fallback = await this.streamOriginal(filePath, ext ?? "jpg", sourceUrl);
        fallback.headers["Cache-Control"] = "no-store";
        fallback.headers["X-Transform-Fallback"] = "original";
        logger.warn({ error: serializeError(error), filePath }, "JPEG transform failed; serving original");
        return fallback;
      }

      await saveToCaches(this.storage, filePath, effectiveParams, cachePath, result.buffer, result.contentType);

      const headers: Record<string, string> = {
        "Content-Length": result.buffer.length.toString(),
        "Cache-Control": IMMUTABLE,
        ETag: derivativeEtag(result.buffer),
      };
      const optimization = result.optimizationResult;
      if (optimization) {
        headers["X-Original-Size"] = optimization.originalSize.toString();
        headers["X-Optimized-Size"] = optimization.optimizedSize.toString();
        headers["X-Compression-Ratio"] = optimization.compressionRatio.toFixed(2);
        headers["X-Savings-Percent"] = optimization.savings.toFixed(1);
      }
      return { kind: "media", buffer: result.buffer, contentType: result.contentType, headers, outcome: "transformed" };
    } finally {
      await source?.cleanup();
      await overlay?.cleanup();
      await chained?.cleanup();
    }
  }

  private async queueVideo(
    { transform, filePath }: TransformRequest,
    params: CombindedTransformParams,
  ): Promise<TransformMedia> {
    let job = await this.queue.getJobByPath(filePath, params);

    if (job?.status === "completed") {
      // Where the worker wrote it: jobs from older versions carry a path
      // derived differently from derivativeCachePath.
      const local = await checkLocalCache(job.cache_path);
      if (local) {
        return {
          kind: "media",
          buffer: local,
          contentType: contentTypeForFormat(
            determineOutputFormat(filePath.split(".").pop()?.toLowerCase(), params.format).format,
          ),
          headers: {
            "X-Video-Status": "ready",
            "Content-Length": local.length.toString(),
            "Cache-Control": IMMUTABLE,
          },
          outcome: "cache",
        };
      }
      // A cloud copy only reaches this point if the cloud cache check above
      // missed it; otherwise the output is gone and the job has to run again.
      if (!(this.storage && (await this.storage.exists(filePath, params)))) {
        logger.warn(
          { jobId: job.id, filePath, cachePath: job.cache_path },
          "Job marked as completed but cache missing - resetting to pending",
        );
        await this.queue.resetJob(job.id);
        job = { ...job, status: "pending" };
      }
    }

    const retryIn = videoFailureRetryIn(
      job && {
        status: job.status,
        completedAt: job.completed_at,
        retryCount: job.retry_count,
        maxRetries: job.max_retries,
      },
      Date.now(),
    );
    if (retryIn !== null) {
      const failed = videoFailedResponse(retryIn);
      return {
        kind: "media",
        buffer: Buffer.from(JSON.stringify(failed.body)),
        contentType: "application/json",
        status: failed.status,
        outcome: "failed",
        headers: failed.headers,
      };
    }

    if (!job || job.status === "error" || job.status === "pending") {
      await this.queue.enqueueTransform(filePath, params, TRANSFORMATION_PRIORITY);
    }

    // Never fall back to the original while the transform is pending: it would
    // ship content whose transformations (watermark, crop, trim) have not been
    // applied yet. Answer 202 and let the client poll /video-status, or simply
    // retry this URL once Retry-After has passed.
    const estimate = await this.queue.estimate(filePath, params);
    return {
      kind: "media",
      buffer: Buffer.from(
        JSON.stringify(
          processingBody(estimate, {
            message: "Video transformation is being processed",
            // Keeps the transformation segment: /video-status resolves the job
            // from the same path + params the transform URL carries
            statusUrl: `${this.urlPrefix}/video-status/${transform ? `${transform}/` : ""}${filePath}`,
          }),
        ),
      ),
      contentType: "application/json",
      status: 202,
      outcome: "queued",
      headers: {
        "X-Video-Status": "processing",
        "Cache-Control": "no-store",
        ...processingHeaders(estimate),
      },
    };
  }

  /**
   * Streams the untouched original: it can weigh hundreds of MB, and
   * buffering it delays the first byte and competes with running ffmpeg jobs
   * for memory.
   */
  private async streamOriginal(
    filePath: string,
    ext: string,
    sourceUrl?: string,
    range?: string,
  ): Promise<TransformMedia> {
    // encodeURIComponent keeps ETag ASCII-only: header values must be a
    // ByteString, and file names can hold NFD-decomposed accents (> 255).
    const headers: Record<string, string> = {
      "Cache-Control": IMMUTABLE,
      ETag: `"${encodeURIComponent(filePath)}-original"`,
      // Players seek, and fragmented MP4s are only fully read, by asking for
      // byte ranges: without them a video plays from the start only.
      "Accept-Ranges": "bytes",
    };
    if (isVideoExt(ext)) headers["X-Video-Status"] = "original";
    // A single range only, as parseByteRange answers anything else with the whole file.
    const wantsRange = !!range && /^bytes=\d*-\d*$/.test(range.trim());
    let status = 200;
    const unsatisfiable = (size?: number): TransformMedia => ({
      kind: "media",
      buffer: Buffer.alloc(0),
      contentType: contentTypeForFormat(ext),
      headers: { ...headers, "Cache-Control": "no-store", ...(size !== undefined && { "Content-Range": `bytes */${size}` }) },
      status: 416,
      outcome: "original",
    });

    try {
      let stream: ReadableStream<Uint8Array>;
      if (sourceUrl) {
        const response = await fetch(sourceUrl, wantsRange ? { headers: { Range: range! } } : undefined);
        if (response.status === 416) return unsatisfiable();
        if (!response.ok || !response.body) {
          throw new Error(`Source URL answered ${response.status}`);
        }
        const length = response.headers.get("content-length");
        if (length) headers["Content-Length"] = length;
        const contentRange = response.headers.get("content-range");
        if (response.status === 206 && contentRange) {
          headers["Content-Range"] = contentRange;
          status = 206;
        }
        stream = response.body;
      } else if (this.storage) {
        const original = await this.storage.downloadOriginalStream(filePath, wantsRange ? range : undefined);
        if (original.unsatisfiable) return unsatisfiable();
        if (original.contentLength) {
          headers["Content-Length"] = original.contentLength.toString();
        }
        if (original.contentRange) {
          headers["Content-Range"] = original.contentRange;
          status = 206;
        }
        stream = original.stream;
      } else {
        const { createReadStream } = await import("fs");
        const { stat } = await import("fs/promises");
        const { Readable } = await import("stream");
        const localPath = path.join(this.paths.public, filePath);
        const size = (await stat(localPath)).size;
        const span = parseByteRange(range, size);
        if (span === "unsatisfiable") return unsatisfiable(size);
        if (span) {
          headers["Content-Range"] = `bytes ${span.start}-${span.end}/${size}`;
          status = 206;
        }
        headers["Content-Length"] = (span ? span.end - span.start + 1 : size).toString();
        stream = Readable.toWeb(createReadStream(localPath, span ?? {})) as ReadableStream<Uint8Array>;
      }
      return { kind: "media", stream, contentType: contentTypeForFormat(ext), headers, ...(status === 206 && { status }), outcome: "original" };
    } catch (error) {
      logger.error({ error: serializeError(error), filePath }, "Failed to serve original");
      throw new Error("Failed to load original");
    }
  }

  /** Drops every cached trace of a file that turned out to be missing. */
  private async forgetDerivatives(filePath: string): Promise<void> {
    this.storage?.invalidateAllCacheEntries(filePath);
    try {
      await deleteCachedFiles(this.paths.cache, filePath);
    } catch (error) {
      logger.warn({ error: serializeError(error), filePath }, "Failed to delete cached files");
    }
  }

  private errorResult(error: unknown, { transform, filePath }: TransformRequest): TransformFailure {
    const message = error instanceof Error ? error.message : String(error);
    const path = transform ? `${transform}/${filePath}` : filePath;

    // Bad transformation parameters are the client's mistake: 400 instead of
    // a 500 that would page us and invite retries.
    if (error instanceof ValidationError) {
      logger.info({ error: message, path }, error.name);
      return { kind: "error", status: 400, message };
    }
    if (error instanceof NotFoundError) return { kind: "error", status: 404, message };
    logger.error({ error: serializeError(error), path }, "Processing error");
    return { kind: "error", status: 500, message };
  }
}
