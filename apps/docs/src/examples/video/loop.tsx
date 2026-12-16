import { VideoLoop } from "@openinary/design/video";

export default function VideoLoopExample() {
  return (
    <VideoLoop
      src="/docs/images/design/clip.mp4"
      poster="/docs/images/design/clip.jpg"
      width={720}
      height={406}
      aria-label="A photo is uploaded, then resized by changing its URL"
      className="mx-auto max-w-[480px]"
    />
  );
}
