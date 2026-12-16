import { DateRangePicker } from "@openinary/design/date-range-picker";
import { Field } from "@openinary/design/field";

export default function DateRangePickerCalendarOnly() {
  return (
    <Field className="w-64" label="Uploaded between">
      <DateRangePicker presets={[]} defaultValue={{ start: "2026-11-24", end: "2026-12-09" }} />
    </Field>
  );
}
