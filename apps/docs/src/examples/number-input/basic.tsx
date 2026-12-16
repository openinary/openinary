import { Field } from "@openinary/design/field";
import { NumberInput } from "@openinary/design/number-input";

export default function NumberInputBasic() {
  return (
    <Field label="Maximum width" description="Larger images are scaled down on upload." className="mx-auto max-w-56">
      <NumberInput defaultValue={2400} min={16} max={8192} step={100} end="px" />
    </Field>
  );
}
