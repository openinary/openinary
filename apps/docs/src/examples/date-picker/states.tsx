import { DatePicker } from "@openinary/design/date-picker";
import { Field } from "@openinary/design/field";

export default function DatePickerStates() {
  return (
    <div className="grid w-full max-w-lg gap-4 sm:grid-cols-2">
      <Field label="Expires on" error="This day is in the past. Pick a later one.">
        <DatePicker defaultValue="2026-11-02" />
      </Field>
      <Field label="Expires on" description="Only an admin can change it." disabled>
        <DatePicker defaultValue="2027-06-30" />
      </Field>
      <DatePicker aria-label="Since" size="small" defaultValue="2026-12-01" />
    </div>
  );
}
