import { Thumbnail } from "@openinary/design/thumbnail";

const files = [
  { name: "handbag.webp", kind: "image" as const, src: "/docs/images/design/handbag.webp", size: "412 KB" },
  { name: "waves.mp4", kind: "video" as const, src: "/docs/images/design/clip.jpg", size: "38.2 MB" },
  { name: "brand-guidelines.pdf", kind: "file" as const, size: "2.1 MB" },
  { name: "Autumn campaign", kind: "folder" as const, size: "48 files" },
];

export default function ThumbnailKinds() {
  return (
    <ul className="flex w-full max-w-sm flex-col gap-3">
      {files.map((file) => (
        <li key={file.name} className="flex items-center gap-2.5 text-oi-meta text-oi-ink">
          <Thumbnail src={file.src} kind={file.kind} />
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <span className="text-oi-ink-weak">{file.size}</span>
        </li>
      ))}
    </ul>
  );
}
