import { Badge } from "@openinary/design/badge";

export default function BadgeInATitle() {
  return (
    <div className="flex w-64 max-w-full min-w-0 items-center gap-2 rounded-oi-lg border border-oi-line bg-oi-card px-4 py-3">
      <span className="truncate text-oi-label">Marketing assets, spring campaign</span>
      <Badge size="small" tone="info" className="flex-none">
        Public
      </Badge>
    </div>
  );
}
