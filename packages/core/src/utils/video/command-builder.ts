import ffmpeg, { FfmpegCommand, FilterSpecification } from "fluent-ffmpeg";
import { readFile, rm } from "fs/promises";
import type { VideoContext, TransformFunction } from "./types";
import type { VideoSettings } from "./config";
import { expectedOutputSeconds } from "../../eta";

/**
 * How far an encode has got. outputSeconds is the duration of the video being
 * produced (the source's, trimmed), which is what the fraction is measured
 * against.
 */
export interface EncodeProgress {
  fraction: number;
  outputSeconds: number;
}

/** "HH:MM:SS.xx", as ffmpeg prints durations and timemarks, in seconds */
function parseTimemark(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const parts = value.split(':').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

/**
 * Builder class for constructing and executing ffmpeg commands
 * Provides a fluent interface for applying multiple transformations
 */
export class VideoCommandBuilder {
  private command: FfmpegCommand;
  private complexFilter: FilterSpecification[];
  private outputVideoStream: string;
  private context: VideoContext;
  private cleanupFunctions: ((() => void) | (() => Promise<void>))[];

  constructor(
    context: VideoContext,
    settings: Pick<VideoSettings, "ffmpegThreads" | "ffmpegNiceness">,
  ) {
    this.context = context;
    this.complexFilter = [];
    this.outputVideoStream = "0:v";
    this.cleanupFunctions = [];
    this.command = ffmpeg(context.inputPath, { niceness: settings.ffmpegNiceness })
      .output(context.outputPath)
      .addOption("-threads", String(settings.ffmpegThreads));

    // -movflags and -max_muxing_queue_size are MOV/MP4 container options and are
    // incompatible with image output formats (image2 muxer used for thumbnails).
    // Only apply them for video output.
    if (context.isImageOutput) {
      this.command = this.command.noAudio();
    } else {
      this.command = this.command
        .addOption("-movflags", "+faststart") // Optimize for web streaming
        .addOption("-max_muxing_queue_size", "1024"); // Prevent buffer issues
    }
  }

  /**
   * Apply one or more transformation functions to the ffmpeg command
   * Returns this for method chaining
   */
  async apply(...transforms: TransformFunction[]): Promise<this> {
    for (const transform of transforms) {
      const response = await transform(
        this.command,
        this.outputVideoStream,
        this.context,
      );

      if (!response) continue;

      const { command, complexFilters, outputVideoStream, cleanupFunc } =
        response;

      if (command) this.command = command;
      if (complexFilters) this.complexFilter.push(...complexFilters);
      if (outputVideoStream) this.outputVideoStream = outputVideoStream;
      if (cleanupFunc) this.cleanupFunctions.push(cleanupFunc);
    }
    return this;
  }

  async execute(onProgress?: (progress: EncodeProgress) => void): Promise<Buffer> {
    try {
      return await readFile(await this.executeToFile(onProgress));
    } finally {
      await rm(this.context.tmpDir, { recursive: true, force: true });
    }
  }

  /**
   * Execute the ffmpeg command and return the path of the encoded file, left
   * on disk so a large output never has to be read into memory. The caller
   * removes context.tmpDir once done with it.
   * Includes a 5-minute timeout to handle large videos (4K, 8K)
   *
   * onProgress is measured against the output's own duration rather than
   * fluent-ffmpeg's `percent`, which divides by the *input* duration and so
   * never gets past a fraction of the way on a trimmed video.
   */
  async executeToFile(onProgress?: (progress: EncodeProgress) => void): Promise<string> {
    const TIMEOUT_MS = 300000; // 5 minutes (increased for 8K videos)

    if (this.complexFilter.length > 0) {
      this.command
        .complexFilter(this.complexFilter)
        .outputOptions(["-map", `[${this.outputVideoStream}]`]);
      // Still-image outputs cannot contain audio, even when the source does.
      if (!this.context.isImageOutput) {
        this.command.outputOptions(["-map", "0:a?"]);
      }
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      // Settles only once the overlay cleanups have run and tmpDir is gone,
      // so a caller (or a test) never sees a failed encode's files linger.
      const fail = async (error: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        try {
          await this.cleanup();
        } catch {
          // The encode's own error is the one worth reporting
        }
        await rm(this.context.tmpDir, { recursive: true, force: true }).catch(() => {});
        reject(error);
      };

      const timeoutId = setTimeout(() => {
        this.command.kill("SIGKILL");
        void fail(
          new Error(
            "Video processing timeout: exceeded 5 minutes. Try reducing video resolution or duration.",
          ),
        );
      }, TIMEOUT_MS);

      this.command.on("start", (cmd) => {
        console.log(cmd);
      });
      
      if (onProgress) {
        let outputSeconds: number | null = null;
        this.command
          .on('codecData', (data: { duration?: string }) => {
            outputSeconds = expectedOutputSeconds(
              parseTimemark(data.duration),
              this.context.params,
            );
          })
          .on('progress', (progress: { timemark?: string }) => {
            const done = parseTimemark(progress.timemark);
            if (!outputSeconds || done === null) return;
            onProgress({
              fraction: Math.min(1, Math.max(0, done / outputSeconds)),
              outputSeconds,
            });
          });
      }

      this.command
        .on("end", async () => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          try {
            await this.cleanup();
            resolve(this.context.outputPath);
          } catch (error) {
            reject(error);
          }
        })
        .on("error", (error) => {
          void fail(new Error(`Video processing failed: ${error.message}`));
        })
        .run();
    });
  }

  async cleanup(): Promise<void> {
    for (const func of this.cleanupFunctions) {
      await func();
    }
  }
}
