import { Field } from "@openinary/design/field";
import { NumberInput } from "@openinary/design/number-input";

export default function NumberInputCompact() {
  return (
    <div className="flex items-center gap-2">
      <Field label="Width" hideLabel className="w-24">
        <NumberInput size="small" steppers={false} start="W" defaultValue={800} min={1} max={8192} />
      </Field>
      <Field label="Height" hideLabel className="w-24">
        <NumberInput size="small" steppers={false} start="H" placeholder="Auto" min={1} max={8192} />
      </Field>
    </div>
  );
}
