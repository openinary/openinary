import { ColorPicker } from "@openinary/design/color-picker";
import { Field } from "@openinary/design/field";

export default function ColorPickerStates() {
  return (
    <div className="grid w-full max-w-lg gap-4 sm:grid-cols-2">
      <Field label="Background" optional description="Empty keeps it transparent.">
        <ColorPicker placeholder="None" />
      </Field>
      <Field label="Caption color" error="Too light to read on white.">
        <ColorPicker defaultValue="#F3F3F1" />
      </Field>
      <Field label="Border" description="Set by the preset." disabled>
        <ColorPicker defaultValue="#0D9488" />
      </Field>
      <Field label="Shadow">
        <ColorPicker size="small" defaultValue="#1B1B1A" />
      </Field>
    </div>
  );
}
