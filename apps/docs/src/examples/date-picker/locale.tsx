import { DatePicker } from "@openinary/design/date-picker";
import { Field } from "@openinary/design/field";

export default function DatePickerLocale() {
  return (
    <div className="flex flex-wrap justify-center gap-4">
      <Field className="w-56" label="French">
        <DatePicker locale="fr" defaultValue="2026-12-15" />
      </Field>
      <div dir="rtl">
        <Field className="w-56" label="Arabic">
          <DatePicker locale="ar-EG" defaultValue="2026-12-15" />
        </Field>
      </div>
    </div>
  );
}
