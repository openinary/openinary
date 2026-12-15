import { Field } from "@openinary/design/field";
import { SegmentedControl, SegmentedControlItem } from "@openinary/design/segmented-control";
import { useState } from "react";

const hints = {
  fill: "Covers the whole frame and cuts what goes past it.",
  fit: "Shows the whole image, with empty space around it.",
  scale: "Stretches the image to the frame.",
};

export default function SegmentedControlField() {
  const [fit, setFit] = useState<keyof typeof hints>("fill");
  return (
    <Field label="Resize" description={hints[fit]} className="mx-auto max-w-xs">
      <SegmentedControl className="w-full" value={fit} onValueChange={setFit}>
        <SegmentedControlItem value="fill">Fill</SegmentedControlItem>
        <SegmentedControlItem value="fit">Fit</SegmentedControlItem>
        <SegmentedControlItem value="scale">Scale</SegmentedControlItem>
      </SegmentedControl>
    </Field>
  );
}
