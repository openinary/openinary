import { Checkbox, CheckboxGroup } from "@openinary/design/checkbox";
import { Field } from "@openinary/design/field";
import { useState } from "react";

export default function CheckboxGroupExample() {
  const [formats, setFormats] = useState(["webp", "jpeg"]);
  return (
    <Field label="Formats to generate" error={formats.length ? undefined : "Pick at least one format."} className="mx-auto max-w-80">
      <CheckboxGroup value={formats} onValueChange={setFormats}>
        <Checkbox value="avif" label="AVIF" />
        <Checkbox value="webp" label="WebP" />
        <Checkbox value="jpeg" label="JPEG" />
      </CheckboxGroup>
    </Field>
  );
}
