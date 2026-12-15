import { Thumbnail } from "@openinary/design/thumbnail";

const files = [
  { name: "handbag.webp", meta: "1200 x 1500", src: "/docs/images/design/handbag.webp" },
  { name: "waves.mp4", meta: "1280 x 720", src: "/docs/images/design/clip.jpg", duration: 12 },
  { name: "vase.webp", meta: "1200 x 1500", src: "/docs/images/design/vase.webp" },
  { name: "press-kit.zip", meta: "18.4 MB" },
];

export default function ThumbnailGrid() {
  return (
    <ul className="grid w-full grid-cols-2 gap-4 sm:grid-cols-4">
      {files.map((file) => (
        <li key={file.name} className="min-w-0">
          <Thumbnail size="tile" src={file.src} kind={file.duration ? "video" : file.src ? "image" : "file"} duration={file.duration} />
          <p className="mt-2 truncate text-oi-label text-oi-ink">{file.name}</p>
          <p className="truncate text-oi-micro text-oi-ink-weak">{file.meta}</p>
        </li>
      ))}
    </ul>
  );
}
