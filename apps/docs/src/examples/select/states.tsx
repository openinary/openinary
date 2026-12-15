import { Field } from "@openinary/design/field";
import { Select } from "@openinary/design/select";

const regions = [
  { value: "eu", label: "Europe (Frankfurt)" },
  { value: "us", label: "United States (Virginia)" },
];

export default function SelectStates() {
  return (
    <div className="mx-auto grid max-w-lg gap-5 sm:grid-cols-2">
      <Field label="Region" error="Pick where the files are stored.">
        <Select items={regions} placeholder="Choose a region" />
      </Field>
      <Field label="Region" disabled description="It cannot change after the first upload.">
        <Select items={regions} defaultValue="eu" />
      </Field>
    </div>
  );
}
