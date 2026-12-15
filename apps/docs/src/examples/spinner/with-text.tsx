import { Spinner } from "@openinary/design/spinner";

export default function SpinnerWithText() {
  return (
    <div role="status" className="flex items-center gap-2 text-oi-meta text-oi-ink-weak">
      <Spinner size={14} label={null} />
      Making hero-banner.webp
    </div>
  );
}
