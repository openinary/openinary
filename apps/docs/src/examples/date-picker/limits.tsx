import { DatePicker } from "@openinary/design/date-picker";
import { Field } from "@openinary/design/field";

export default function DatePickerLimits() {
  return (
    <Field className="w-64" label="Show logs from" description="Logs are kept for 30 days.">
      <DatePicker defaultValue="2026-12-08" min="2026-11-16" max="2026-12-15" />
    </Field>
  );
}
