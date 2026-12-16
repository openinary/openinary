import { DatePicker } from "@openinary/design/date-picker";
import { Field } from "@openinary/design/field";
import { useState } from "react";

export default function DatePickerField() {
  const [expires, setExpires] = useState<string | null>(null);

  return (
    <Field
      className="w-64"
      label="Expires on"
      optional
      description={expires ? "The key stops working at the end of that day." : "The key never expires."}
    >
      <DatePicker value={expires} onValueChange={setExpires} placeholder="No expiry" clearable />
    </Field>
  );
}
