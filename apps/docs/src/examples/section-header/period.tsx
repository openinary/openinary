import { SectionHeader } from "@openinary/design/section-header";
import { SegmentedControl, SegmentedControlItem } from "@openinary/design/segmented-control";
import { useState } from "react";

export default function SectionHeaderPeriod() {
  const [days, setDays] = useState("30");
  return (
    <SectionHeader
      level={3}
      title="Bandwidth"
      meta={`Last ${days} days`}
      actions={
        <SegmentedControl aria-label="Period" size="small" value={days} onValueChange={setDays}>
          <SegmentedControlItem value="7">7 days</SegmentedControlItem>
          <SegmentedControlItem value="30">30 days</SegmentedControlItem>
          <SegmentedControlItem value="90">90 days</SegmentedControlItem>
        </SegmentedControl>
      }
    />
  );
}
