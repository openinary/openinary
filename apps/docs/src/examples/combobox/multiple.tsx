import { Combobox } from "@openinary/design/combobox";
import { Field } from "@openinary/design/field";

const countries = [
  { label: "Europe", items: ["France", "Germany", "Italy", "Netherlands", "Spain"].map((c) => ({ value: c, label: c })) },
  { label: "Americas", items: ["Brazil", "Canada", "Mexico", "United States"].map((c) => ({ value: c, label: c })) },
];

export default function ComboboxMultiple() {
  return (
    <Field label="Countries that can download" description="Everywhere, when the list is empty." className="mx-auto max-w-80">
      <Combobox multiple items={countries} defaultValue={["France", "Germany", "Canada"]} placeholder="Add a country" />
    </Field>
  );
}
