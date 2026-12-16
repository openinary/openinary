import { Button } from "@openinary/design/button";
import { EmptyState } from "@openinary/design/empty-state";
import { SearchX } from "lucide-react";

export default function EmptyStateSmall() {
  return (
    <div className="mx-auto max-w-sm rounded-oi-lg border border-oi-line bg-oi-card">
      <EmptyState
        size="small"
        icon={<SearchX />}
        title="No file matches “banner”"
        description="Two filters are on."
        actions={<Button size="small">Clear the filters</Button>}
      />
    </div>
  );
}
