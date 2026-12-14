import type { JobStatus } from "@openinary/core/eta";

// What the media container asks of the database. The container is a Node
// process with no D1 binding, so it POSTs one of these to
// http://db.internal/, which MediaContainer's outbound interception hands to
// worker/container-db.ts inside the Worker (no public route, no secret: the
// host only exists for this container's own outbound traffic).

/** A video_job row as the container writes it; meteredAt stays the Worker's. */
export type VideoJobRow = {
  id: string;
  filePath: string;
  paramsJson: string;
  cachePath: string;
  status: JobStatus;
  priority: number;
  progress: number;
  error: string | null;
  retryCount: number;
  maxRetries: number;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
};

/** The columns of an external bucket the container needs to open it. */
export type ExternalBucketRow = {
  id: string;
  storage: string;
  provider: string | null;
  endpoint: string | null;
  region: string | null;
  bucketName: string | null;
  prefix: string | null;
  accessKeyId: string | null;
  secretEnc: string | null;
};

export type ContainerDbRequest =
  | { op: "hydrate"; completedSince: number }
  | { op: "upsert"; job: VideoJobRow }
  | { op: "delete"; id: string }
  | { op: "deleteFile"; filePath: string }
  | { op: "retention"; completedBefore: number; limit: number }
  | { op: "meter"; job: Pick<VideoJobRow, "id" | "filePath" | "startedAt" | "completedAt"> }
  | { op: "bucket"; id: string };

export const CONTAINER_DB_HOST = "db.internal";
