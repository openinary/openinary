import { Field } from "@openinary/design/field";
import { Radio, RadioGroup } from "@openinary/design/radio";

export default function RadioBasic() {
  return (
    <Field label="When a file has the same name" className="mx-auto max-w-96">
      <RadioGroup defaultValue="rename">
        <Radio value="rename" label="Keep both" description="The new one becomes hero-banner-2.jpg." />
        <Radio value="replace" label="Replace the old one" description="Every page that uses its URL shows the new file." />
        <Radio value="skip" label="Skip the upload" />
      </RadioGroup>
    </Field>
  );
}
