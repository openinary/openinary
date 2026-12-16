import { Field } from "@openinary/design/field";
import { Slider } from "@openinary/design/slider";
import { useState } from "react";

export default function SliderRange() {
  const [clip, setClip] = useState<readonly number[]>([4, 18]);
  return (
    <Field label="Trim" description={`The clip will last ${clip[1] - clip[0]} seconds.`} className="mx-auto max-w-96">
      <Slider
        value={clip}
        onValueChange={setClip}
        max={42}
        minStepsBetweenValues={1}
        format={{ style: "unit", unit: "second", unitDisplay: "narrow" }}
        thumbLabels={["Start", "End"]}
      />
    </Field>
  );
}
