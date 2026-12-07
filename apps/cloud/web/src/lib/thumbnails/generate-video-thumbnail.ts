import { encodePath } from "@openinary/ui";
import { ALL_FORMATS, Input, UrlSource, VideoSampleSink } from "mediabunny";
import { drawCover } from "./shapes";

// Mirrors the container's tt_5 (thumbnailTime=5s) default so a freshly
// client-generated thumbnail looks like what the container would have
// produced for the same asset.
const THUMB_TIMESTAMP_SECONDS = 5;

// Reads the original video through the tenant-scoped, cookie-authenticated
// /download/* route (now Range-capable - see worker/app.ts) via mediabunny's
// UrlSource, which only requests the byte ranges it actually needs (moov
// atom + one GOP) rather than downloading the whole file. One frame is
// decoded, then cover-cropped into the single dashboard thumbnail (see
// shapes.ts).
export async function generateVideoThumbnail(
  apiBaseUrl: string,
  path: string,
): Promise<Blob | null> {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new UrlSource(`${apiBaseUrl}/download/${encodePath(path)}`, {
      requestInit: { credentials: "include" },
    }),
  });
  try {
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack || !(await videoTrack.canDecode())) return null;
    const duration = await videoTrack.computeDuration();
    // Some files carry packets that no decoder accepts (the browser's own
    // player fails at the same spot): an earlier frame then, rather than no
    // preview at all. A fresh sink per try, since a failed decode closes it.
    let sample = null;
    let failure: unknown = null;
    for (const at of [Math.min(THUMB_TIMESTAMP_SECONDS, duration / 2), 1, 0]) {
      if (at > duration) continue;
      try {
        sample = await new VideoSampleSink(videoTrack).getSample(at);
        if (sample) break;
      } catch (error) {
        failure = error;
      }
    }
    if (!sample) {
      if (failure) throw failure;
      return null;
    }
    try {
      const paint = (ctx: OffscreenCanvasRenderingContext2D) =>
        sample.drawWithFit(ctx, { fit: "cover" });
      return await drawCover(paint);
    } finally {
      sample.close();
    }
  } finally {
    input.dispose();
  }
}
