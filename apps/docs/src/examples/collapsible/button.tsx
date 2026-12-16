import { Button } from "@openinary/design/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@openinary/design/collapsible";
import { ChevronDown } from "lucide-react";

export default function CollapsibleButton() {
  return (
    <Collapsible className="mx-auto max-w-sm" defaultOpen>
      <CollapsibleTrigger render={<Button iconEnd={<ChevronDown />}>Response headers</Button>} />
      <CollapsibleContent>
        <pre className="overflow-x-auto rounded-oi-md border border-oi-line bg-oi-card p-3 font-oi-mono text-[12px] leading-5 text-oi-ink-soft">
          {"content-type: image/webp\ncache-control: public, max-age=31536000\nx-cache: HIT"}
        </pre>
      </CollapsibleContent>
    </Collapsible>
  );
}
