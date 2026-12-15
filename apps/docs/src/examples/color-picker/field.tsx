import { ColorPicker } from "@openinary/design/color-picker";
import { Field } from "@openinary/design/field";
import { useState } from "react";

export default function ColorPickerField() {
  const [background, setBackground] = useState("#2257C7");

  return (
    <Field className="w-64" label="Background" description={`Fills what the image leaves empty: b_${background.slice(1)}`}>
      <ColorPicker value={background} onValueChange={setBackground} />
    </Field>
  );
}
