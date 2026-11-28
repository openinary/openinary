import { randomUUID } from "crypto";
import type { Db } from "shared";
import {
  logger,
  serializeError,
  type VideoJobRecord as VideoJob,
  type JobStats,
  type JobStatus,
  type VideoJobStore,
} from "@openinary/core";

type VideoTransformParams = Parameters<VideoJobStore["createJob"]>[1];

/**
 * Normalize params to a consistent JSON string. Sorts keys alphabetically so
 * the same params always produce the same string regardless of key order.
 */
function normalizeParamsJson(params: unknown): string {
  if (!params || typeof params !== "object") {
    return JSON.stringify(params);
  }

  const sortedKeys = Object.keys(params).sort();
  const normalized: Record<string, unknown> = {};

  for (const key of sortedKeys) {
    normalized[key] = (params as Record<string, unknown>)[key];
  }

  return JSON.stringify(normalized);
}

/**
 * VideoJobStore over the self-hosted SQLite database (video_jobs, see
 * shared/db.ts), scoped to one bucket: every bucket runs its own queue, and a
 * worker must never pick up (or reset) a job whose files live elsewhere. The
 * default bucket's jobs keep bucket_id "".
 */
export class SqliteVideoJobStore implements VideoJobStore {
  constructor(
    private db: Db,
    private maxRetries = 3,
    private bucketId = "",
  ) {}

  createJob(
    filePath: string,
    params: VideoTransformParams,
    cachePath: string,
    priority: number = 2,
  ): string {
    const jobId = randomUUID();
    const paramsJson = normalizeParamsJson(params);
    const now = Date.now();

    try {
      // Check if a job with the same file_path and params already exists
      const existingJob = this.db
        .prepare(
          "SELECT id, status FROM video_jobs WHERE bucket_id = ? AND file_path = ? AND params_json = ? AND status IN ('pending', 'processing')",
        )
        .get(this.bucketId, filePath, paramsJson) as
        | { id: string; status: string }
        | undefined;

      if (existingJob) {
        logger.debug(
          {
            existingJobId: existingJob.id,
            status: existingJob.status,
            filePath,
          },
          "Job already exists, returning existing job ID",
        );
        return existingJob.id;
      }

      // Create new job
      this.db
        .prepare(
          `INSERT INTO video_jobs (
            id, file_path, params_json, cache_path, status, priority,
            progress, retry_count, max_retries, created_at, bucket_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          jobId,
          filePath,
          paramsJson,
          cachePath,
          "pending",
          priority,
          0,
          0,
          this.maxRetries,
          now,
          this.bucketId,
        );

      logger.info({ jobId, filePath, priority }, "Created new video job");
      return jobId;
    } catch (error) {
      logger.error(
        { error: serializeError(error), filePath },
        "Failed to create job",
      );
      throw error;
    }
  }

  getNextPendingJob(): VideoJob | null {
    try {
      const getAndUpdate = this.db.transaction(() => {
        const job = this.db
          .prepare(
            `SELECT * FROM video_jobs
             WHERE bucket_id = ? AND status = 'pending'
             ORDER BY priority ASC, created_at ASC
             LIMIT 1`,
          )
          .get(this.bucketId) as VideoJob | undefined;

        if (!job) {
          return null;
        }

        const now = Date.now();
        this.db
          .prepare(
            "UPDATE video_jobs SET status = 'processing', started_at = ? WHERE id = ?",
          )
          .run(now, job.id);

        return { ...job, status: "processing" as JobStatus, started_at: now };
      });

      const job = getAndUpdate();

      if (job) {
        logger.debug(
          { jobId: job.id, filePath: job.file_path },
          "Retrieved next pending job",
        );
      }

      return job;
    } catch (error) {
      logger.error(
        { error: serializeError(error) },
        "Failed to get next pending job",
      );
      return null;
    }
  }

  updateJobStatus(
    jobId: string,
    status: JobStatus,
    progress?: number,
    error?: string,
  ): void {
    try {
      const updates: string[] = ["status = ?"];
      const values: any[] = [status];

      if (progress !== undefined) {
        updates.push("progress = ?");
        values.push(progress);
      }

      if (error !== undefined) {
        updates.push("error = ?");
        values.push(error);
      }

      if (
        status === "completed" ||
        status === "error" ||
        status === "cancelled"
      ) {
        updates.push("completed_at = ?");
        values.push(Date.now());
      }

      values.push(jobId);

      const query = `UPDATE video_jobs SET ${updates.join(", ")} WHERE id = ?`;
      this.db.prepare(query).run(...values);

      logger.debug({ jobId, status, progress }, "Updated job status");
    } catch (error) {
      logger.error(
        { error: serializeError(error), jobId, status },
        "Failed to update job status",
      );
      throw error;
    }
  }

  getJobByFileAndParams(
    filePath: string,
    params: VideoTransformParams,
  ): VideoJob | null {
    try {
      const paramsJson = normalizeParamsJson(params);
      const job = this.db
        .prepare(
          "SELECT * FROM video_jobs WHERE bucket_id = ? AND file_path = ? AND params_json = ? ORDER BY created_at DESC LIMIT 1",
        )
        .get(this.bucketId, filePath, paramsJson) as VideoJob | undefined;

      return job || null;
    } catch (error) {
      logger.error(
        { error: serializeError(error), filePath },
        "Failed to get job by file and params",
      );
      return null;
    }
  }

  getJobById(jobId: string): VideoJob | null {
    try {
      const job = this.db
        .prepare("SELECT * FROM video_jobs WHERE id = ? AND bucket_id = ?")
        .get(jobId, this.bucketId) as VideoJob | undefined;

      return job || null;
    } catch (error) {
      logger.error(
        { error: serializeError(error), jobId },
        "Failed to get job by ID",
      );
      return null;
    }
  }

  getJobStats(): JobStats {
    try {
      const stats = this.db
        .prepare(
          `SELECT
            COUNT(*) as total,
            SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
            SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) as processing,
            SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
            SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as error
           FROM video_jobs WHERE bucket_id = ?`,
        )
        .get(this.bucketId) as JobStats;

      return stats;
    } catch (error) {
      logger.error({ error: serializeError(error) }, "Failed to get job stats");
      return { total: 0, pending: 0, processing: 0, completed: 0, error: 0 };
    }
  }

  getRecentJobs(limit: number = 50, offset: number = 0): VideoJob[] {
    try {
      return this.db
        .prepare(
          "SELECT * FROM video_jobs WHERE bucket_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?",
        )
        .all(this.bucketId, limit, offset) as VideoJob[];
    } catch (error) {
      logger.error(
        { error: serializeError(error), limit, offset },
        "Failed to get recent jobs",
      );
      return [];
    }
  }

  getJobsByStatus(status: JobStatus, limit: number = 50): VideoJob[] {
    try {
      return this.db
        .prepare(
          "SELECT * FROM video_jobs WHERE bucket_id = ? AND status = ? ORDER BY created_at DESC LIMIT ?",
        )
        .all(this.bucketId, status, limit) as VideoJob[];
    } catch (error) {
      logger.error(
        { error: serializeError(error), status, limit },
        "Failed to get jobs by status",
      );
      return [];
    }
  }

  countProcessingJobs(): number {
    try {
      const result = this.db
        .prepare(
          "SELECT COUNT(*) as count FROM video_jobs WHERE bucket_id = ? AND status = 'processing'",
        )
        .get(this.bucketId) as { count: number };

      return result.count;
    } catch (error) {
      logger.error(
        { error: serializeError(error) },
        "Failed to count processing jobs",
      );
      return 0;
    }
  }

  cleanupOldJobs(olderThanHours: number = 24): number {
    try {
      const cutoffTime = Date.now() - olderThanHours * 60 * 60 * 1000;

      const result = this.db
        .prepare(
          `DELETE FROM video_jobs
           WHERE bucket_id = ? AND status IN ('completed', 'error', 'cancelled')
           AND completed_at < ?`,
        )
        .run(this.bucketId, cutoffTime);

      if (result.changes > 0) {
        logger.info(
          { deletedCount: result.changes, olderThanHours },
          "Cleaned up old jobs",
        );
      }

      return result.changes;
    } catch (error) {
      logger.error(
        { error: serializeError(error), olderThanHours },
        "Failed to cleanup old jobs",
      );
      return 0;
    }
  }

  retryFailedJob(jobId: string): boolean {
    try {
      const job = this.getJobById(jobId);

      if (!job) {
        logger.warn({ jobId }, "Cannot retry: job not found");
        return false;
      }

      if (job.status !== "error") {
        logger.warn(
          { jobId, status: job.status },
          "Cannot retry: job is not in error state",
        );
        return false;
      }

      if (job.retry_count >= job.max_retries) {
        logger.warn(
          { jobId, retry_count: job.retry_count },
          "Cannot retry: max retries reached",
        );
        return false;
      }

      this.db
        .prepare(
          `UPDATE video_jobs
           SET status = 'pending',
               retry_count = retry_count + 1,
               error = NULL,
               started_at = NULL,
               completed_at = NULL
           WHERE id = ?`,
        )
        .run(jobId);

      logger.info(
        { jobId, retry_count: job.retry_count + 1 },
        "Job scheduled for retry",
      );
      return true;
    } catch (error) {
      logger.error(
        { error: serializeError(error), jobId },
        "Failed to retry job",
      );
      return false;
    }
  }

  cancelJob(jobId: string): boolean {
    try {
      const job = this.getJobById(jobId);

      if (!job) {
        logger.warn({ jobId }, "Cannot cancel: job not found");
        return false;
      }

      if (job.status !== "pending") {
        logger.warn(
          { jobId, status: job.status },
          "Cannot cancel: job is not pending",
        );
        return false;
      }

      this.db
        .prepare(
          "UPDATE video_jobs SET status = 'cancelled', completed_at = ? WHERE id = ?",
        )
        .run(Date.now(), jobId);

      logger.info({ jobId }, "Job cancelled");
      return true;
    } catch (error) {
      logger.error(
        { error: serializeError(error), jobId },
        "Failed to cancel job",
      );
      return false;
    }
  }

  deleteJob(jobId: string): boolean {
    try {
      const result = this.db
        .prepare("DELETE FROM video_jobs WHERE id = ? AND bucket_id = ?")
        .run(jobId, this.bucketId);

      if (result.changes > 0) {
        logger.info({ jobId }, "Job deleted");
        return true;
      }

      logger.warn({ jobId }, "Job not found for deletion");
      return false;
    } catch (error) {
      logger.error(
        { error: serializeError(error), jobId },
        "Failed to delete job",
      );
      return false;
    }
  }

  resetOrphanedProcessingJobs(): number {
    try {
      const result = this.db
        .prepare(
          `UPDATE video_jobs
           SET status = 'pending', started_at = NULL
           WHERE bucket_id = ? AND status = 'processing'`,
        )
        .run(this.bucketId);

      if (result.changes > 0) {
        logger.warn(
          { resetCount: result.changes },
          "Reset orphaned processing jobs to pending",
        );
      }

      return result.changes;
    } catch (error) {
      logger.error(
        { error: serializeError(error) },
        "Failed to reset orphaned processing jobs",
      );
      return 0;
    }
  }

  deleteJobsByFilePath(filePath: string): number {
    try {
      const result = this.db
        .prepare("DELETE FROM video_jobs WHERE bucket_id = ? AND file_path = ?")
        .run(this.bucketId, filePath);

      if (result.changes > 0) {
        logger.info(
          { filePath, deletedCount: result.changes },
          "Deleted jobs for file path",
        );
      } else {
        logger.debug({ filePath }, "No jobs found for file path");
      }

      return result.changes;
    } catch (error) {
      logger.error(
        { error: serializeError(error), filePath },
        "Failed to delete jobs by file path",
      );
      return 0;
    }
  }
}
