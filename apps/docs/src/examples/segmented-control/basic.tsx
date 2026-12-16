import { SegmentedControl, SegmentedControlItem } from "@openinary/design/segmented-control";
import { LayoutGrid, List } from "lucide-react";

export default function SegmentedControlBasic() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <SegmentedControl aria-label="Period" defaultValue="30d">
        <SegmentedControlItem value="24h">24 hours</SegmentedControlItem>
        <SegmentedControlItem value="7d">7 days</SegmentedControlItem>
        <SegmentedControlItem value="30d">30 days</SegmentedControlItem>
      </SegmentedControl>
      <SegmentedControl aria-label="Layout" defaultValue="grid">
        <SegmentedControlItem value="grid" icon={<LayoutGrid />} aria-label="Grid" />
        <SegmentedControlItem value="list" icon={<List />} aria-label="List" />
      </SegmentedControl>
      <SegmentedControl aria-label="File type" defaultValue="all" size="small">
        <SegmentedControlItem value="all">All</SegmentedControlItem>
        <SegmentedControlItem value="images">Images</SegmentedControlItem>
        <SegmentedControlItem value="videos" disabled>
          Videos
        </SegmentedControlItem>
      </SegmentedControl>
    </div>
  );
}
