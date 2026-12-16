import { Button } from "@openinary/design/button";
import { SectionHeader } from "@openinary/design/section-header";
import { Plus } from "lucide-react";

export default function SectionHeaderBasic() {
  return (
    <div className="flex flex-col gap-2">
      <SectionHeader level={3} title="API keys" meta="3" actions={<Button icon={<Plus />}>New key</Button>} />
      <div className="rounded-oi-lg border border-oi-line bg-oi-card px-4 py-3 text-oi-meta text-oi-ink-weak">
        Website, Mobile app, Staging
      </div>
    </div>
  );
}
