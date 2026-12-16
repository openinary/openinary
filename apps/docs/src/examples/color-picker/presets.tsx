import { ColorPicker } from "@openinary/design/color-picker";
import { Field } from "@openinary/design/field";

const brand = ["#FFFFFF", "#F5F5F4", "#1B1B1A", "#2257C7", "#0D9488", "#D97706", "#DB2777"];

export default function ColorPickerPresets() {
  return (
    <Field className="w-64" label="Text color">
      <ColorPicker defaultValue="#1B1B1A" presets={brand} />
    </Field>
  );
}
