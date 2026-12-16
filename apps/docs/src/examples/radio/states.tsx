import { Field } from "@openinary/design/field";
import { Radio, RadioGroup } from "@openinary/design/radio";

export default function RadioStates() {
  return (
    <div className="mx-auto grid max-w-lg gap-6 sm:grid-cols-2">
      <Field label="Access" error="Choose who can open the files.">
        <RadioGroup>
          <Radio value="public" label="Anyone with the URL" />
          <Radio value="signed" label="Signed URLs only" />
        </RadioGroup>
      </Field>
      <Field label="Region" disabled description="Set when the bucket was created.">
        <RadioGroup defaultValue="eu">
          <Radio value="eu" label="Europe" />
          <Radio value="us" label="United States" />
        </RadioGroup>
      </Field>
    </div>
  );
}
