import { Field } from "@openinary/design/field";
import { NumberInput } from "@openinary/design/number-input";
import { Select } from "@openinary/design/select";
import { Slider } from "@openinary/design/slider";
import { Textarea } from "@openinary/design/textarea";

const fits = [
  { value: "cover", label: "Cover" },
  { value: "contain", label: "Contain" },
];

export default function FieldControls() {
  return (
    <div className="mx-auto grid max-w-lg gap-5 sm:grid-cols-2">
      <Field label="Width">
        <NumberInput defaultValue={800} min={1} end="px" />
      </Field>
      <Field label="Fit">
        <Select items={fits} defaultValue="cover" />
      </Field>
      <Field label="Quality" className="sm:col-span-2">
        <Slider defaultValue={80} />
      </Field>
      <Field label="Alternative text" optional className="sm:col-span-2">
        <Textarea rows={2} />
      </Field>
    </div>
  );
}
