import { MiddleTruncation } from "@openinary/design/middle-truncation";
import { FileIcon } from "@openinary/design/tree";

const files = [
  ["hero-banner.jpg", "482 KB"],
  ["summer-campaign-hero-banner-desktop-v3-final.jpg", "1.2 MB"],
  ["summer-campaign-hero-banner-desktop-v3-final.webp", "310 KB"],
];

export default function MiddleTruncationFiles() {
  return (
    <ul className="mx-auto flex w-full max-w-[280px] flex-col gap-2 text-oi-body">
      {files.map(([name, size]) => (
        <li key={name} className="flex items-center gap-2">
          <FileIcon name={name} />
          <MiddleTruncation>{name}</MiddleTruncation>
          <span className="ms-auto shrink-0 text-oi-meta text-oi-ink-weak">{size}</span>
        </li>
      ))}
    </ul>
  );
}
