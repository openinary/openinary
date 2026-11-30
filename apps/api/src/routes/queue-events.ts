import { Hono } from "hono";
import { stream } from "hono/streaming";
import { type RouteDeps, type VideoJobRecord, logger, serializeError } from "@openinary/core";

const HEARTBEAT_MS = 30_000;

export function createQueueEventsRoute(deps: RouteDeps) {
  const { queue: videoJobQueue } = deps;
  const queueEvents = new Hono();

  /** GET /queue/events: the queue's job events as Server-Sent Events. */
  queueEvents.get("/", (c) => {
    const clientId = Math.random().toString(36).substring(7);
    logger.info({ clientId }, "New SSE client connected");

    c.header("Content-Type", "text/event-stream");
    c.header("Cache-Control", "no-cache");
    c.header("Connection", "keep-alive");
    c.header("X-Accel-Buffering", "no"); // Disable nginx buffering

    return stream(c, async (stream) => {
      const send = (event: string, data: unknown) => {
        try {
          stream.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        } catch (error) {
          logger.error({ error: serializeError(error), clientId }, "Failed to send SSE message");
        }
      };

      send("connected", { clientId });

      const listeners = {
        "job:created": (job: VideoJobRecord) =>
          send("job:created", {
            jobId: job.id,
            filePath: job.file_path,
            status: job.status,
            priority: job.priority,
          }),
        "job:started": (job: VideoJobRecord) =>
          send("job:started", { jobId: job.id, filePath: job.file_path, status: job.status }),
        "job:progress": (job: VideoJobRecord, progress: number) =>
          send("job:progress", { jobId: job.id, progress }),
        "job:completed": (job: VideoJobRecord) =>
          send("job:completed", { jobId: job.id, filePath: job.file_path, status: job.status }),
        "job:error": (job: VideoJobRecord, error: Error) =>
          send("job:error", {
            jobId: job.id,
            filePath: job.file_path,
            status: job.status,
            error: error.message,
          }),
      };
      for (const [event, listener] of Object.entries(listeners)) videoJobQueue.on(event, listener);
      const heartbeat = setInterval(() => send("heartbeat", { timestamp: Date.now() }), HEARTBEAT_MS);

      await new Promise<void>((resolve) => stream.onAbort(resolve));
      clearInterval(heartbeat);
      for (const [event, listener] of Object.entries(listeners)) videoJobQueue.off(event, listener);
      logger.info({ clientId }, "SSE client disconnected");
    });
  });

  return queueEvents;
}
