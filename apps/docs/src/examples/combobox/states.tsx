import { Combobox } from "@openinary/design/combobox";
import { Field } from "@openinary/design/field";

const buckets = [
  { value: "marketing", label: "Marketing assets" },
  { value: "products", label: "Product photos" },
];

export default function ComboboxStates() {
  return (
    <div className="mx-auto grid max-w-lg gap-5 sm:grid-cols-2">
      <Field label="Copy to" error="Pick a bucket.">
        <Combobox items={buckets} placeholder="Search buckets" />
      </Field>
      <Field label="Synced from" disabled description="Stop the sync to change it.">
        <Combobox multiple items={buckets} defaultValue={["marketing", "products"]} />
      </Field>
    </div>
  );
}
