import { Thumbnail } from "@openinary/design/thumbnail";

export default function ThumbnailFit() {
  return (
    <div className="grid mx-auto w-full max-w-md grid-cols-3 gap-4 text-center text-oi-micro text-oi-ink-weak">
      <div>
        <Thumbnail size="tile" src="/docs/images/design/handbag.webp" className="mb-2" />
        cover
      </div>
      <div>
        <Thumbnail size="tile" fit="contain" src="/docs/images/design/handbag.webp" className="mb-2" />
        contain
      </div>
      <div>
        <Thumbnail size="tile" fit="contain" src="/docs/favicon.svg" className="mb-2" />
        transparent
      </div>
    </div>
  );
}
