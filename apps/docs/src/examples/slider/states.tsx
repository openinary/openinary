import { Field } from "@openinary/design/field";
import { Slider } from "@openinary/design/slider";

export default function SliderStates() {
  return (
    <div className="mx-auto grid max-w-lg gap-6 sm:grid-cols-2">
      <Field label="Blur" error="Over 60, faces are no longer readable.">
        <Slider defaultValue={72} />
      </Field>
      <Field label="Opacity" disabled description="Add a watermark first.">
        <Slider defaultValue={0.5} max={1} step={0.05} format={{ style: "percent" }} />
      </Field>
    </div>
  );
}
