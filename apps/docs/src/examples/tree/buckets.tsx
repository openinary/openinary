import { Tree, TreeItem } from "@openinary/design/tree";
import { Archive, Database } from "lucide-react";
import { useState } from "react";

export default function TreeBuckets() {
  const [place, setPlace] = useState("marketing/campaigns");
  return (
    <div className="mx-auto grid max-w-[320px] gap-3">
      <Tree aria-label="Buckets" selected={place} onSelectedChange={setPlace} defaultExpanded={["marketing"]}>
        <TreeItem value="marketing" label="Marketing assets" icon={<Database />}>
          <TreeItem value="marketing/campaigns" label="campaigns">{[]}</TreeItem>
          <TreeItem value="marketing/products" label="products">{[]}</TreeItem>
        </TreeItem>
        <TreeItem value="product" label="Product photos" icon={<Database />}>
          <TreeItem value="product/2026" label="2026">{[]}</TreeItem>
        </TreeItem>
        <TreeItem value="archive" label="Old website" icon={<Archive />} end="Paused" disabled />
      </Tree>
      <p className="border-t border-oi-line pt-3 text-oi-meta text-oi-ink-weak">Showing {place}</p>
    </div>
  );
}
