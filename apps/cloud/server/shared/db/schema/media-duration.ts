import { real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Source duration (seconds) of every uploaded video, parsed once at upload
 * time (see worker/video-duration.ts) since the Worker has no ffmpeg to
 * re-derive it later. `filePath` is the same "{tenantRoot}/{path}" key used
 * throughout the Worker and video_job - one row per video, deleted
 * alongside the original.
 */
export const mediaDuration = sqliteTable("media_duration", {
  filePath: text("file_path").primaryKey(),
  seconds: real("seconds").notNull(),
});
