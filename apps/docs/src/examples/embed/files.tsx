import { Embed } from "@openinary/design/embed";
import { FileIcon } from "@openinary/design/tree";

const files = [
  ["summer-campaign-hero-banner-desktop-v3-final.jpg", "JPEG, 17 KB", "/docs/images/design/clip.jpg"],
  ["product-tour.mp4", "MP4, 131 KB", "/docs/images/design/clip.mp4"],
] as const;

export default function EmbedFiles() {
  return (
    <div className="grid w-full max-w-[360px] gap-2">
      {files.map(([name, details, url]) => (
        <Embed key={name} href={url} download={name} title={name} description={details} media={<FileIcon name={name} />} />
      ))}
    </div>
  );
}
