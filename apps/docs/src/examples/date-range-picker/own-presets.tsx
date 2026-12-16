import { DateRangePicker, type DateRangePreset, dateRangePresets } from "@openinary/design/date-range-picker";
import { Field } from "@openinary/design/field";

const presets: DateRangePreset[] = [
  { label: "This billing period", range: (today) => ({ start: "2026-12-04", end: today }) },
  { label: "Last billing period", range: () => ({ start: "2026-11-04", end: "2026-12-03" }) },
  ...dateRangePresets.filter((preset) => preset.label !== "Today"),
];

export default function DateRangePickerOwnPresets() {
  return (
    <Field className="w-64" label="Usage period" description="Usage is kept from the day the workspace was created.">
      <DateRangePicker presets={presets} min="2026-10-04" clearable />
    </Field>
  );
}
