import { Badge } from "@openinary/design/badge";

export default function BadgeTones() {
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge>Draft</Badge>
        <Badge tone="info">New</Badge>
        <Badge tone="success">Connected</Badge>
        <Badge tone="warning">Expires soon</Badge>
        <Badge tone="danger">Revoked</Badge>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge size="small">Draft</Badge>
        <Badge size="small" tone="info">
          New
        </Badge>
        <Badge size="small" tone="success">
          Connected
        </Badge>
        <Badge size="small" tone="warning">
          Expires soon
        </Badge>
        <Badge size="small" tone="danger">
          Revoked
        </Badge>
      </div>
    </div>
  );
}
