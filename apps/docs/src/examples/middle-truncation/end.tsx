import { MiddleTruncation } from "@openinary/design/middle-truncation";

export default function MiddleTruncationEnd() {
  return (
    <div className="mx-auto flex w-full flex-col max-w-[220px] gap-2 text-oi-body">
      <div className="font-oi-mono">
        <MiddleTruncation end={4}>req_7f3a91c04be2d85561aa9e0c42d7</MiddleTruncation>
      </div>
      <MiddleTruncation end={22}>campaigns/2026/summer/desktop/hero-banner-final.jpg</MiddleTruncation>
    </div>
  );
}
