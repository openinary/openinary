import type { TransformFunction } from "./types";
import { getVideoInfo } from "./video-info";

const END_MARGIN_SECONDS = 0.5;

async function clampToDuration(inputPath: string, time: number): Promise<number> {
  const duration = await getVideoInfo(inputPath).then((info) => info.duration, () => 0);
  // ffprobe gives "N/A" when the file has no duration (browser recordings), and "N/A" <= 0 is false.
  if (!(duration > 0)) return time;
  return Math.max(0, Math.min(time, duration - END_MARGIN_SECONDS));
}

/**
 * Apply thumbnail extraction transformation
 * Extracts a single frame from the video at the specified time
 */
export const applyThumbnailExtraction: TransformFunction = async (
  command,
  outputVideoStream,
  context,
) => {
  if (!context.isThumbnail) {
    return;
  }

  // Determine the time to extract the thumbnail from
  // Priority: thumbnailTime > startOffset > 0
  const requested = context.params.thumbnailTime ?? context.params.startOffset ?? 0;
  const time = requested > 0 ? await clampToDuration(context.inputPath, requested) : 0;

  // Seek to the specified time and extract a single frame.
  // Do NOT force "-f image2" here: ffmpeg infers the correct muxer from the
  // output file extension (e.g. .webp → webp muxer, .png → png muxer).
  // Forcing image2 would override that and break webp/avif/png output.
  return { command: command.seekInput(time).frames(1) };
};
