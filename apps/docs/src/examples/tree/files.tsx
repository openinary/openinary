import { Tree, TreeItem } from "@openinary/design/tree";

export default function TreeFiles() {
  return (
    <div className="mx-auto max-w-[320px] rounded-oi-lg border border-oi-line bg-oi-card p-1">
      <Tree aria-label="Files of Marketing assets" defaultExpanded={["campaigns", "campaigns/summer"]} defaultSelected="campaigns/summer/hero-banner.jpg">
        <TreeItem value="campaigns" label="campaigns" end="128">
          <TreeItem value="campaigns/summer" label="summer" end="3">
            <TreeItem value="campaigns/summer/hero-banner.jpg" label="hero-banner.jpg" />
            <TreeItem value="campaigns/summer/launch.mp4" label="launch.mp4" />
            <TreeItem value="campaigns/summer/hero" label="summer-campaign-hero-banner-desktop-v3.webp" />
          </TreeItem>
          <TreeItem value="campaigns/winter" label="winter" end="0">
            {[]}
          </TreeItem>
        </TreeItem>
        <TreeItem value="products" label="products" end="1,024">
          <TreeItem value="products/chair.png" label="chair.png" />
        </TreeItem>
        <TreeItem value="openinary.config.ts" label="openinary.config.ts" />
        <TreeItem value="brand-guidelines.pdf" label="brand-guidelines.pdf" />
      </Tree>
    </div>
  );
}
