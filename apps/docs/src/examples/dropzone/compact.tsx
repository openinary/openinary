import { Dropzone } from "@openinary/design/dropzone";
import { Thumbnail } from "@openinary/design/thumbnail";

const uploads = [
  { name: "hero-banner.jpg", kind: "image" as const, status: "Uploaded" },
  { name: "product-tour.mp4", kind: "video" as const, status: "64%" },
];

export default function DropzoneCompact() {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
      <Dropzone compact multiple accept="image/*,video/*" onFiles={() => {}} />
      <ul className="flex flex-col gap-2">
        {uploads.map((file) => (
          <li key={file.name} className="flex items-center gap-2 text-oi-meta text-oi-ink">
            <Thumbnail kind={file.kind} />
            <span className="min-w-0 flex-1 truncate">{file.name}</span>
            <span className="text-oi-ink-weak">{file.status}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
