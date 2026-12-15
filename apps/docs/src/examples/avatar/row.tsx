import { Avatar } from "@openinary/design/avatar";
import { Badge } from "@openinary/design/badge";

export default function AvatarRow() {
  return (
    <div className="flex w-72 max-w-full items-center gap-3">
      <Avatar name="Alex" size={32} decorative />
      <div className="min-w-0 flex-1">
        <div className="truncate text-oi-label">Alex</div>
        <div className="truncate text-oi-meta text-oi-ink-weak">alex@example.com</div>
      </div>
      <Badge size="small">Owner</Badge>
    </div>
  );
}
