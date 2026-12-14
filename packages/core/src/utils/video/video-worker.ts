import { EventEmitter } from "events";
import { transformVideoToFile } from "./index";
import { saveFileToCache } from "../cache";
import { stageSource, type StagedSource } from "../stage-source";
import type { CloudStorage } from "../storage/index";
import logger, { serializeError } from "../logger";
import type { VideoJobRecord, VideoJobStore } from "./queue-store";
import type { detectVideoSettings } from "./config";
import type { EnginePaths } from "../../config/paths";
import { contentTypeForFormat, determineOutputFormat } from "../../url/media-types";
import {
  summarizeVideoSamples,
  videoCodecFamily,
  type VideoTimingSample,
  type VideoTimingStats,
} from "../../eta";

// Progress is a write per update (a Postgres upsert in the cloud store), so
// it is persisted at most this often - enough for a 202 or a status poll to
// extrapolate from, without turning an encode into a stream of writes.
const PROGRESS_WRITE_INTERVAL_MS = 2000;
// Finished jobs remembered for estimates. Recent ones are what predicts the
// next: same machine, same load.
const MAX_TIMING_SAMPLES = 50;

export interface WorkerEvents {
  "job:created": (job: VideoJobRecord) => void;
  "job:started": (job: VideoJobRecord) => void;
  "job:progress": (job: VideoJobRecord, progress: number) => void;
  "job:completed": (job: VideoJobRecord) => void;
  "job:error": (job: VideoJobRecord, error: Error) => void;
}

export class VideoWorker extends EventEmitter {
  private intervalId: NodeJS.Timeout | null = null;
  private maxConcurrent: number;
  private pollInterval: number;
  private isAcquiring: boolean = false;
  /**
   * Jobs this worker is running right now. VIDEO_MAX_CONCURRENT caps this,
   * not the store's count of "processing" rows: on a shared Postgres those
   * include other nodes' jobs and orphans of a crashed run (reset only after
   * hours), which must not use up this node's slots.
   */
  private inFlight = 0;
  /** Ids of the jobs counted in inFlight, so shutdown can hand them back. */
  private inFlightIds = new Set<string>();
  /** Set by start() before its first await, cleared by stop(). */
  private running = false;
  private timingSamples: VideoTimingSample[] = [];

  /** `transcode` runs the encode itself (ffmpeg unless a test swaps it). */
  constructor(
    private storage: CloudStorage | null,
    private store: VideoJobStore,
    private paths: EnginePaths,
    private video: ReturnType<typeof detectVideoSettings>,
    private transcode: typeof transformVideoToFile = transformVideoToFile,
  ) {
    super();
    this.maxConcurrent = video.settings.maxConcurrent;
    this.pollInterval = video.settings.pollIntervalMs;
  }

  /**
   * Resets orphaned jobs, then starts polling. Resolves once polling has
   * begun. Rejects (without polling) when the store's reset rejects, which
   * the instance's store does only when the database can't be opened; a
   * reset query that fails is logged by the store and counts as nothing
   * reset. Either way the reset has finished before this worker claims a
   * job, so it can never put one of this worker's own jobs back.
   */
  async start(): Promise<void> {
    if (this.running) {
      logger.warn("Worker already started");
      return;
    }
    this.running = true;

    logger.info(
      {
        maxConcurrent: this.maxConcurrent,
        pollInterval: this.pollInterval,
        ...this.video.source,
        ffmpegThreads: this.video.settings.ffmpegThreads,
        ffmpegNiceness: this.video.settings.ffmpegNiceness,
      },
      "Starting video worker",
    );

    // Jobs left "processing" by a crash or restart, which nothing is running.
    let resetCount: number;
    try {
      resetCount = await this.store.resetOrphanedProcessingJobs();
    } catch (error) {
      this.running = false;
      throw error;
    }
    if (resetCount > 0) {
      logger.info(
        { resetCount },
        "Reset orphaned processing jobs on worker start",
      );
    }

    await this.seedTimingSamples();
    // stop() was called while the reset or the seeding ran
    if (!this.running) return;

    this.intervalId = setInterval(() => {
      this.fillAvailableSlots().catch((error) => {
        logger.error(
          { error: serializeError(error) },
          "Error in worker polling loop",
        );
      });
    }, this.pollInterval);

    this.fillAvailableSlots().catch((error) => {
      logger.error(
        { error: serializeError(error) },
        "Error in initial job processing",
      );
    });
  }

  /**
   * Jobs the store still remembers from before this process started. Their
   * output duration was never recorded, so they only inform the whole-job
   * figure; the per-codec speed is relearned from the first jobs this run.
   */
  private async seedTimingSamples(): Promise<void> {
    try {
      for (const job of await this.store.getJobsByStatus("completed", MAX_TIMING_SAMPLES)) {
        if (!job.started_at || !job.completed_at) continue;
        this.timingSamples.push({
          codec: videoCodecFamily(JSON.parse(job.params_json)),
          wallSeconds: (job.completed_at - job.started_at) / 1000,
          outputSeconds: null,
        });
      }
    } catch (error) {
      logger.warn(
        { error: serializeError(error) },
        "Could not seed video timing samples",
      );
    }
  }

  private recordTimingSample(sample: VideoTimingSample): void {
    this.timingSamples.unshift(sample);
    this.timingSamples.length = Math.min(
      this.timingSamples.length,
      MAX_TIMING_SAMPLES,
    );
  }

  /** How long recent jobs took, for processing-time estimates */
  getTimingStats(): VideoTimingStats {
    return summarizeVideoSamples(this.timingSamples);
  }

  stop(): void {
    this.running = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      logger.info("Video worker stopped");
    }
  }

  /**
   * Stops, then puts the jobs this worker is still running back to pending,
   * for a process about to exit. On Postgres the boot reset only frees
   * "processing" jobs hours old (they may be another node's), so without
   * this a restart mid-encode would strand them that long.
   */
  async releaseInFlight(): Promise<number> {
    this.stop();
    const ids = [...this.inFlightIds];
    await Promise.all(ids.map((id) => this.store.updateJobStatus(id, "pending", 0)));
    return ids.length;
  }

  /**
   * Fill every free concurrency slot with pending jobs (runs on each poll tick)
   */
  async fillAvailableSlots(): Promise<void> {
    // Serialize acquisition so overlapping ticks don't grab the same job
    if (this.isAcquiring) {
      return;
    }

    try {
      this.isAcquiring = true;

      while (true) {
        if (this.inFlight >= this.maxConcurrent) {
          logger.debug(
            { inFlight: this.inFlight, maxConcurrent: this.maxConcurrent },
            "Max concurrent jobs reached, waiting...",
          );
          break;
        }

        // Atomically marks it as processing
        const job = await this.store.getNextPendingJob();
        if (!job) {
          break; // No more pending jobs
        }

        logger.info(
          {
            jobId: job.id,
            filePath: job.file_path,
            priority: job.priority,
            inFlight: this.inFlight + 1,
            maxConcurrent: this.maxConcurrent,
          },
          "Dispatching video job",
        );

        // Fire and forget; errors are handled inside processJob. The slot is
        // taken before the next loop turn and freed once the job is done
        // with, whatever its outcome.
        this.inFlight++;
        this.inFlightIds.add(job.id);
        this.processJob(job)
          .catch((error) => {
            logger.error(
              { error: serializeError(error), jobId: job.id },
              "Unhandled error in job processing",
            );
          })
          .finally(() => {
            this.inFlight--;
            this.inFlightIds.delete(job.id);
          });
      }
    } finally {
      this.isAcquiring = false;
    }
  }

  private async processJob(job: VideoJobRecord): Promise<void> {
    this.emit("job:started", job);

    let source: StagedSource | undefined;
    let encoded: Awaited<ReturnType<typeof transformVideoToFile>> | undefined;
    // The latest progress write (it never rejects), awaited before the final
    // status so a slow progress write can't land after it and flip it back.
    let progressWrite: Promise<void> = Promise.resolve();
    try {
      const params = JSON.parse(job.params_json);
      source = await stageSource(this.storage, this.paths, job.file_path);

      // Process video, persisting how far it has got so a 202 or a status
      // poll can tell the caller when it will be done
      let outputSeconds: number | null = null;
      let lastPercent = 0;
      let lastWriteAt = 0;
      encoded = await this.transcode(source.path, params, {
        storage: this.storage,
        paths: this.paths,
        settings: this.video.settings,
      }, (progress) => {
        outputSeconds = progress.outputSeconds;
        // Stopped for shutdown: the job was handed back to pending, so a late
        // progress write must not mark it processing again.
        if (!this.running) return;
        // 100 is the store's "done" and only completion may write it
        const percent = Math.min(99, Math.floor(progress.fraction * 100));
        const now = Date.now();
        if (
          percent <= lastPercent ||
          now - lastWriteAt < PROGRESS_WRITE_INTERVAL_MS
        ) {
          return;
        }
        lastPercent = percent;
        lastWriteAt = now;
        // Not awaited: ffmpeg reports progress synchronously, and progress
        // is advisory, so losing one update must not fail (or slow) the encode
        progressWrite = progressWrite
          .then(() => this.store.updateJobStatus(job.id, "processing", percent))
          .then(() => {
            this.emit("job:progress", { ...job, progress: percent }, percent);
          })
          .catch((error) => {
            logger.warn(
              { error: serializeError(error), jobId: job.id },
              "Failed to record video job progress",
            );
          });
      });

      await progressWrite;
      await saveFileToCache(job.cache_path, encoded.filePath);

      if (this.storage) {
        const sourceExt = job.file_path.split(".").pop()?.toLowerCase();
        const { format } = determineOutputFormat(sourceExt, params.format);
        const contentType = contentTypeForFormat(format);
        await this.storage.uploadFile(job.file_path, params, encoded.filePath, contentType);
      }

      await this.store.updateJobStatus(job.id, "completed", 100);

      if (job.started_at) {
        this.recordTimingSample({
          codec: videoCodecFamily(params),
          wallSeconds: (Date.now() - job.started_at) / 1000,
          outputSeconds,
        });
      }

      logger.info(
        { jobId: job.id, filePath: job.file_path },
        "Video job completed successfully",
      );

      this.emit("job:completed", {
        ...job,
        status: "completed",
        progress: 100,
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";

      logger.error(
        {
          error: serializeError(error),
          jobId: job.id,
          filePath: job.file_path,
        },
        "Video job processing failed",
      );
      await progressWrite;

      if (job.retry_count < job.max_retries) {
        logger.info(
          {
            jobId: job.id,
            retryCount: job.retry_count + 1,
            maxRetries: job.max_retries,
          },
          "Scheduling job for retry",
        );

        // retryFailedJob only takes a job already in "error".
        await this.store.updateJobStatus(job.id, "error", job.progress, errorMessage);
        await this.store.retryFailedJob(job.id);
      } else {
        await this.store.updateJobStatus(job.id, "error", job.progress, errorMessage);
        this.emit(
          "job:error",
          { ...job, status: "error", error: errorMessage },
          error as Error,
        );
      }
    } finally {
      await encoded?.cleanup();
      await source?.cleanup();
    }
  }

  /** How many jobs this worker runs at once. */
  getMaxConcurrent(): number {
    return this.maxConcurrent;
  }

  /** Jobs this worker is running right now (what VIDEO_MAX_CONCURRENT caps). */
  getInFlightCount(): number {
    return this.inFlight;
  }

  async getStats() {
    return {
      maxConcurrent: this.maxConcurrent,
      pollInterval: this.pollInterval,
      isRunning: !!this.intervalId,
      /** Every job in "processing" in the store, other nodes' included. */
      processingCount: await this.store.countProcessingJobs(),
      /** This worker's own running jobs. */
      inFlightCount: this.inFlight,
    };
  }
}
