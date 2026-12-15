import { Thumbnail } from "@openinary/design/thumbnail";

export default function ThumbnailSizes() {
  return (
    <div className="flex items-end gap-5">
      <Thumbnail src="/docs/images/design/vase.webp" alt="A ceramic vase" />
      <Thumbnail size="base" src="/docs/images/design/vase.webp" alt="A ceramic vase" />
      <div className="w-40">
        <Thumbnail size="tile" src="/docs/images/design/vase.webp" alt="A ceramic vase" />
      </div>
    </div>
  );
}
