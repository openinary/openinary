import { VideoTransformParams } from "../../types";

export const JOB_STATUSES = ["pending", "processing", "completed", "error", "cancelled"] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

/** A video job as every store persists it. */
export interface VideoJobRecord {
  id: string;
  file_path: string;
  params_json: string;
  cache_path: string;
  status: JobStatus;
  priority: number;
  progress: number;
  error: string | null;
  retry_count: number;
  max_retries: number;
  created_at: number;
  started_at: number | null;
  completed_at: number | null;
}

export interface JobStats {
  total: number;
  pending: number;
  processing: number;
  completed: number;
  error: number;
}

/**
 * Persistence contract for the video transformation queue: the instance's
 * database (SQLite or Postgres) when self-hosted
 * (apps/api/src/config/video-job-store.ts), Postgres on Openinary Cloud
 * (apps/cloud/server/container/video-job-store.ts). Every method is async.
 */
export interface VideoJobStore {
  createJob(
    filePath: string,
    params: VideoTransformParams,
    cachePath: string,
    priority?: number,
  ): Promise<string>;

  /** Atomically claims and returns the next pending job, or null if none. */
  getNextPendingJob(): Promise<VideoJobRecord | null>;

  updateJobStatus(
    jobId: string,
    status: JobStatus,
    progress?: number,
    error?: string,
  ): Promise<void>;

  getJobByFileAndParams(
    filePath: string,
    params: VideoTransformParams,
  ): Promise<VideoJobRecord | null>;

  getJobById(jobId: string): Promise<VideoJobRecord | null>;

  getJobStats(): Promise<JobStats>;

  getRecentJobs(limit?: number, offset?: number): Promise<VideoJobRecord[]>;

  getJobsByStatus(status: JobStatus, limit?: number): Promise<VideoJobRecord[]>;

  countProcessingJobs(): Promise<number>;

  cleanupOldJobs(olderThanHours?: number): Promise<number>;

  /** Puts a job in "error" back to pending; false for a job in any other state. */
  retryFailedJob(jobId: string): Promise<boolean>;

  cancelJob(jobId: string): Promise<boolean>;

  deleteJob(jobId: string): Promise<boolean>;

  /** Resets jobs orphaned by a crash/restart (stuck in "processing") back to "pending". */
  resetOrphanedProcessingJobs(): Promise<number>;

  deleteJobsByFilePath(filePath: string): Promise<number>;
}
